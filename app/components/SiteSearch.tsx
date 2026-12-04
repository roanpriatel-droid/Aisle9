import {useEffect, useId, useRef, useState} from 'react';
import {
  Link,
  useFetcher,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router';
import {Image, Money} from '@shopify/hydrogen';
import {
  getEmptyPredictiveSearchResult,
  urlWithTrackingParams,
  type PredictiveSearchReturn,
} from '~/lib/search';
import {COLLECTIONS, SEARCH_UI} from '~/lib/brand';

export const SITE_SEARCH_INPUT_ID = 'site-search-input';

/** Focus the store-wide search bar (used by the header's compact button). */
export function focusSiteSearch(): boolean {
  const el = document.getElementById(SITE_SEARCH_INPUT_ID) as
    | HTMLInputElement
    | null;
  if (!el) return false;
  window.scrollTo({top: 0, behavior: 'smooth'});
  el.focus({preventScroll: true});
  el.select();
  return true;
}

function SearchIcon() {
  return (
    <svg
      aria-hidden
      className="site-search-icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="square"
    >
      <circle cx="10" cy="10" r="6.5" />
      <path d="M15 15l6 6" />
    </svg>
  );
}

/** Bold the part of a title that matches what was typed. */
function Highlight({text, term}: {text: string; term: string}) {
  const t = term.trim();
  if (!t) return <>{text}</>;
  const i = text.toLowerCase().indexOf(t.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + t.length)}</mark>
      {text.slice(i + t.length)}
    </>
  );
}

/**
 * STORE DIRECTORY — the prominent, always-visible search strip under the header.
 * Live product suggestions (photo, title, price), keyboard navigation
 * (↑ ↓ Enter Esc, "/" or ⌘K to focus), and quick-try chips.
 */
export function SiteSearch() {
  const location = useLocation();
  const navigate = useNavigate();
  const listId = useId();
  const fetcher = useFetcher<PredictiveSearchReturn>({key: `site-search-${listId}`});
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [searchParams] = useSearchParams();
  const onResultsPage = location.pathname.startsWith('/search');
  const urlTerm = onResultsPage ? (searchParams.get('q') ?? '') : '';
  const [value, setValue] = useState(urlTerm);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = value.trim();

  // Debounced predictive fetch.
  useEffect(() => {
    if (!term || !open) return;
    const id = setTimeout(() => {
      void fetcher.submit(
        {q: term, limit: 6, predictive: true},
        {method: 'GET', action: '/search'},
      );
    }, 160);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, open]);

  // "/" and ⌘K / Ctrl+K focus the bar; click outside closes the panel.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing =
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.isContentEditable);
      if ((e.key === '/' && !typing) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, []);

  // Close the panel when the page changes; on the results page keep the box
  // showing what was searched, elsewhere reset it.
  useEffect(() => {
    setOpen(false);
    setActive(-1);
    setValue(urlTerm);
  }, [location.pathname, location.search, urlTerm]);

  const result = fetcher.data?.result ?? getEmptyPredictiveSearchResult();
  const products = term ? result.items.products : [];
  const loading = !!term && fetcher.state !== 'idle';
  const showPanel = open && !!term;
  const rows = products.length;

  function go(q: string) {
    setOpen(false);
    inputRef.current?.blur();
    void navigate(`/search?q=${encodeURIComponent(q)}`);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (active >= 0 && active < rows) {
      const p = products[active];
      setOpen(false);
      inputRef.current?.blur();
      void navigate(
        urlWithTrackingParams({
          baseUrl: `/products/${p.handle}`,
          trackingParams: p.trackingParameters,
          term,
        }),
      );
      return;
    }
    if (term) go(term);
    else inputRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (rows ? (a + 1) % rows : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (rows ? (a <= 0 ? rows - 1 : a - 1) : -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActive(-1);
      inputRef.current?.blur();
    }
  }

  return (
    <section
      className="site-search"
      aria-label="Search the store"
      ref={rootRef}
    >
      <div className="site-search-inner">
        <p className="site-search-eyebrow" aria-hidden>
          <span className="site-search-dot" /> {SEARCH_UI.label} ·{' '}
          <strong>{SEARCH_UI.hint}</strong>
        </p>

        <form
          className="site-search-form"
          role="search"
          action="/search"
          method="get"
          onSubmit={onSubmit}
        >
          <SearchIcon />
          <input
            id={SITE_SEARCH_INPUT_ID}
            ref={inputRef}
            className="site-search-input"
            name="q"
            type="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder={SEARCH_UI.placeholder}
            aria-label="Search for a shirt"
            role="combobox"
            aria-expanded={showPanel}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              active >= 0 ? `${listId}-opt-${active}` : undefined
            }
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
          />
          <kbd className="site-search-kbd" aria-hidden>
            /
          </kbd>
          <button className="site-search-go" type="submit">
            <SearchIcon />
            <span>{SEARCH_UI.button}</span>
          </button>

          {showPanel && (
            <div className="site-search-panel" id={listId} role="listbox">
              {loading && !rows && (
                <p className="site-search-status">{SEARCH_UI.loading}</p>
              )}

              {!loading && !rows && (
                <div className="site-search-status">
                  <p>{SEARCH_UI.empty(term)}</p>
                  <p className="site-search-help">
                    {SEARCH_UI.emptyHelp}{' '}
                    <Link
                      to={COLLECTIONS.shopAll}
                      onClick={() => setOpen(false)}
                    >
                      {SEARCH_UI.browseAll}
                    </Link>
                    .
                  </p>
                </div>
              )}

              {!!rows && (
                <ul>
                  {products.map((p, i) => {
                    const variant = p.selectedOrFirstAvailableVariant;
                    const image = variant?.image;
                    return (
                      <li
                        key={p.id}
                        id={`${listId}-opt-${i}`}
                        role="option"
                        aria-selected={i === active}
                        className={i === active ? 'is-active' : undefined}
                        onMouseEnter={() => setActive(i)}
                      >
                        <Link
                          to={urlWithTrackingParams({
                            baseUrl: `/products/${p.handle}`,
                            trackingParams: p.trackingParameters,
                            term,
                          })}
                          onClick={() => setOpen(false)}
                        >
                          {image ? (
                            <Image
                              alt=""
                              src={image.url}
                              width={96}
                              height={96}
                              className="site-search-thumb"
                            />
                          ) : (
                            <span className="site-search-thumb" aria-hidden />
                          )}
                          <span className="site-search-title">
                            <Highlight text={p.title} term={term} />
                          </span>
                          {variant?.price && (
                            <span className="site-search-price">
                              <Money data={variant.price} withoutTrailingZeros />
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!!rows && (
                <button
                  type="button"
                  className="site-search-all"
                  onClick={() => go(term)}
                >
                  {SEARCH_UI.seeAll(term)} →
                </button>
              )}
            </div>
          )}
        </form>

        <p className="site-search-chips">
          <span className="site-search-try">{SEARCH_UI.tryLabel}</span>
          {SEARCH_UI.chips.map((chip) => (
            <Link
              key={chip}
              className="site-search-chip"
              to={`/search?q=${encodeURIComponent(chip)}`}
              prefetch="intent"
            >
              {chip}
            </Link>
          ))}
        </p>
      </div>
    </section>
  );
}
