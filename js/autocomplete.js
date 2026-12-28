/**
 * Address search box: suggestions while typing, keyboard navigation and clear button.
 */

import { MIN_QUERY_LENGTH, searchParisPlaces } from './api.js';
import { NO_ADDRESS_MESSAGE } from './messages.js';
import { markActiveSuggestion, renderSuggestions } from './ui.js';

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
    this.noResult = document.getElementById('search-no-result');

    this.results = [];
    this.activeIndex = -1;
    this.typingTimer = null;
    this.request = null;
    this.enterSignal = null;

    this.input.addEventListener('input', () => this.handleInput());
    this.input.addEventListener('keydown', (evt) => this.handleKeydown(evt));
    this.input.addEventListener('blur', () => this.scheduleBlur());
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
    this.typingTimer = null;
    this.request?.abort();
    this.request = null;
  }

  /** The message under the field, when the typed text matches no address. */
  setNoResult(isShown) {
    this.noResult.textContent = isShown ? NO_ADDRESS_MESSAGE : '';
    this.noResult.hidden = !isShown;
  }

  close() {
    this.cancelPending();
    this.setNoResult(false);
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

  /** Without a list to click on, nothing is worth waiting for: the pending request is dropped. */
  scheduleBlur() {
    setTimeout(() => this.handleBlur(), this.results.length ? BLUR_DELAY_MS : 0);
  }

  handleBlur() {
    if (document.activeElement === this.input) return;
    // Enter asked for this search: leaving the field, to close a phone keyboard, must not drop it.
    if (this.request && this.request.signal === this.enterSignal) return;
    this.close();
  }

  handleInput() {
    const query = this.input.value.trim();
    this.clearBtn.hidden = query.length === 0;

    this.cancelPending();
    this.setNoResult(false);

    if (query.length < MIN_QUERY_LENGTH) {
      this.close();
      return;
    }
    // The listed places answer another text: Enter must not choose one of them.
    if (this.results.length) this.activate(-1);
    this.typingTimer = setTimeout(() => this.suggest(query), TYPING_PAUSE_MS);
  }

  /**
   * Asks the service in place of any pending request.
   * Resolves to null when cancelled meanwhile, even if the answer was already on its way.
   */
  async lookUp(query) {
    this.cancelPending();
    const request = new AbortController();
    this.request = request;
    const { signal } = request;
    try {
      const places = await searchParisPlaces(query, signal);
      return signal.aborted ? null : places;
    } catch (err) {
      if (signal.aborted) return null;
      throw err;
    } finally {
      if (this.request === request) this.request = null;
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
    // An answer that beats the delayed blur must not flash a list under a field already left.
    if (document.activeElement !== this.input) return;
    if (!results.length) {
      this.close();
      this.setNoResult(true);
      return;
    }
    this.results = results;
    this.input.setAttribute('aria-expanded', 'true');
    renderSuggestions(this.list, {
      results,
      activeIndex: 0,
      onChoose: (place) => this.choose(place),
    });
    this.activate(0);
  }

  /**
   * An index of -1 leaves the listed places without a selection.
   */
  activate(index) {
    this.activeIndex = index;
    const selected = markActiveSuggestion(this.list, index);
    // The focus stays in the field: this tells screen readers which option the arrows reached.
    if (selected) this.input.setAttribute('aria-activedescendant', selected.id);
    else this.input.removeAttribute('aria-activedescendant');
  }

  handleKeydown(evt) {
    if (evt.key === 'Escape') this.dismiss(evt);
    else if (evt.key === 'Enter' && this.activeIndex < 0) this.searchTypedText(evt);
    else if (this.results.length) this.handleListKey(evt);
  }

  dismiss(evt) {
    // Chrome empties a search field on Escape: keep the text when there is something else to drop.
    if (this.results.length || this.typingTimer !== null || this.request) evt.preventDefault();
    this.close();
  }

  handleListKey(evt) {
    const count = this.results.length;
    // An arrow picks a listed place: new suggestions must not replace the list under the user.
    const move = (index) => {
      this.cancelPending();
      this.activate(index);
    };
    const actions = {
      ArrowDown: () => move((this.activeIndex + 1) % count),
      ArrowUp: () => move(this.activeIndex > 0 ? this.activeIndex - 1 : count - 1),
      Enter: () => this.choose(this.results[this.activeIndex]),
    };
    if (Object.hasOwn(actions, evt.key)) {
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
    this.close(); // suggestions for an earlier text must not stay under the answer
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
