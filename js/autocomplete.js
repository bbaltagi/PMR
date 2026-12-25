/**
 * Address search box: suggestions while typing, keyboard navigation and clear button.
 */

import { MIN_QUERY_LENGTH, searchParisPlaces } from './api.js';
import { renderSuggestions } from './ui.js';

const TYPING_PAUSE_MS = 220; // waits for a pause before asking the service
const BLUR_DELAY_MS = 160; // lets a click on a suggestion happen before the list closes

export class AddressSearch {
  constructor({ onChoose, onNoResult }) {
    this.onChoose = onChoose;
    this.onNoResult = onNoResult;
    this.input = document.getElementById('search-input');
    this.clearBtn = document.getElementById('search-clear-btn');
    this.list = document.getElementById('autocomplete-list');

    this.results = [];
    this.activeIndex = -1;
    this.typingTimer = null;
    this.request = null;

    this.input.addEventListener('input', () => this.handleInput());
    this.input.addEventListener('keydown', (evt) => this.handleKeydown(evt));
    this.input.addEventListener('blur', () => setTimeout(() => this.close(), BLUR_DELAY_MS));
    this.clearBtn.addEventListener('click', () => {
      this.clear();
      this.close();
      this.focus();
    });
  }

  focus() {
    this.input.focus();
  }

  clear() {
    this.input.value = '';
    this.clearBtn.hidden = true;
  }

  close() {
    this.results = [];
    this.activeIndex = -1;
    this.list.hidden = true;
    this.list.replaceChildren();
    this.input.setAttribute('aria-expanded', 'false');
  }

  choose(place) {
    this.input.value = place.label;
    this.clearBtn.hidden = false;
    this.close();
    this.onChoose(place);
  }

  handleInput() {
    const query = this.input.value.trim();
    this.clearBtn.hidden = query.length === 0;

    clearTimeout(this.typingTimer);
    this.request?.abort();

    if (query.length < MIN_QUERY_LENGTH) {
      this.close();
      return;
    }
    this.typingTimer = setTimeout(() => this.suggest(query), TYPING_PAUSE_MS);
  }

  async suggest(query) {
    this.request = new AbortController();
    try {
      this.show(await searchParisPlaces(query, this.request.signal));
    } catch (err) {
      // An aborted request was replaced by a newer one, which owns the list now.
      if (err.name !== 'AbortError') this.close();
    }
  }

  show(results) {
    if (!results.length) {
      this.close();
      return;
    }
    this.results = results;
    this.input.setAttribute('aria-expanded', 'true');
    this.activate(0);
  }

  activate(index) {
    this.activeIndex = index;
    renderSuggestions(this.list, {
      results: this.results,
      activeIndex: index,
      onChoose: (place) => this.choose(place),
    });
  }

  handleKeydown(evt) {
    if (!this.results.length) {
      if (evt.key === 'Enter') this.searchTypedText(evt);
      return;
    }

    const count = this.results.length;
    const actions = {
      ArrowDown: () => this.activate((this.activeIndex + 1) % count),
      ArrowUp: () => this.activate((this.activeIndex - 1 + count) % count),
      Enter: () => this.choose(this.results[this.activeIndex]),
    };
    if (evt.key === 'Escape') {
      this.close();
    } else if (Object.hasOwn(actions, evt.key)) {
      evt.preventDefault();
      actions[evt.key]();
    }
  }

  /**
   * Goes straight to the best match when Enter is pressed before the suggestions are shown.
   */
  async searchTypedText(evt) {
    const query = this.input.value.trim();
    if (query.length < MIN_QUERY_LENGTH) return;
    evt.preventDefault();
    try {
      const [bestMatch] = await searchParisPlaces(query);
      if (bestMatch) this.choose(bestMatch);
      else this.onNoResult();
    } catch {
      // Known defect, see issue #13: the user gets no message when the service fails.
    }
  }
}
