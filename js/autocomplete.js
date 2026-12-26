/**
 * Address search box: suggestions while typing, keyboard navigation and clear button.
 */

import { MIN_QUERY_LENGTH, searchParisPlaces } from './api.js';
import { renderSuggestions } from './ui.js';

const TYPING_PAUSE_MS = 220; // waits for a pause before asking the service
const BLUR_DELAY_MS = 160; // lets a click on a suggestion happen before the list closes

export class AddressSearch {
  constructor({ onSubmit, onChoose, onNoResult, onError }) {
    this.onSubmit = onSubmit;
    this.onChoose = onChoose;
    this.onNoResult = onNoResult;
    this.onError = onError;
    this.input = document.getElementById('search-input');
    this.clearBtn = document.getElementById('search-clear-btn');
    this.list = document.getElementById('autocomplete-list');

    this.results = [];
    this.activeIndex = -1;
    this.typingTimer = null;
    this.request = null;
    this.enterSignal = null;

    this.input.addEventListener('input', () => this.handleInput());
    this.input.addEventListener('keydown', (evt) => this.handleKeydown(evt));
    this.input.addEventListener('blur', () => setTimeout(() => this.handleBlur(), BLUR_DELAY_MS));
    this.clearBtn.addEventListener('click', () => {
      this.clear();
      this.focus();
    });
  }

  focus() {
    this.input.focus();
  }

  clear() {
    this.input.value = '';
    this.clearBtn.hidden = true;
    this.close();
  }

  /**
   * Drops what would later change the list or start a search.
   */
  cancelPending() {
    clearTimeout(this.typingTimer);
    this.request?.abort();
  }

  close() {
    this.cancelPending();
    this.results = [];
    this.activeIndex = -1;
    this.list.hidden = true;
    this.list.replaceChildren();
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
  }

  choose(place) {
    this.input.value = place.label;
    this.clearBtn.hidden = false;
    this.close();
    this.onChoose(place);
  }

  handleBlur() {
    if (document.activeElement === this.input) return;
    // Enter asked for this search: leaving the field, to close a phone keyboard, must not drop it.
    if (this.enterSignal && !this.enterSignal.aborted) return;
    this.close();
  }

  handleInput() {
    const query = this.input.value.trim();
    this.clearBtn.hidden = query.length === 0;

    this.cancelPending();

    if (query.length < MIN_QUERY_LENGTH) {
      this.close();
      return;
    }
    this.typingTimer = setTimeout(() => this.suggest(query), TYPING_PAUSE_MS);
  }

  /**
   * Asks the service in place of any pending request.
   * Resolves to null when cancelled meanwhile, even if the answer was already on its way.
   */
  async lookUp(query) {
    this.cancelPending();
    this.request = new AbortController();
    const { signal } = this.request;
    try {
      const places = await searchParisPlaces(query, signal);
      return signal.aborted ? null : places;
    } catch (err) {
      if (signal.aborted) return null;
      throw err;
    }
  }

  async suggest(query) {
    try {
      const places = await this.lookUp(query);
      if (places) this.show(places);
    } catch {
      // No message while typing: pressing Enter searches again and reports the failure.
      this.close();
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
    // The focus stays in the field: this tells screen readers which option the arrows reached.
    const { id } = this.list.querySelector('[aria-selected="true"]');
    this.input.setAttribute('aria-activedescendant', id);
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
    this.onSubmit();
    let places;
    try {
      const pending = this.lookUp(query);
      this.enterSignal = this.request.signal;
      places = await pending;
    } catch {
      this.onError();
      return;
    }
    if (!places) return; // cancelled
    if (places.length) this.choose(places[0]);
    else this.onNoResult();
  }
}
