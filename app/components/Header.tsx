import {Suspense} from 'react';
import {Await, NavLink, useAsyncValue, useNavigate} from 'react-router';
import {
  type CartViewPayload,
  useAnalytics,
  useOptimisticCart,
} from '@shopify/hydrogen';
import type {HeaderQuery, CartApiQueryFragment} from 'storefrontapi.generated';
import {useAside} from '~/components/Aside';
import {AisleMarker} from '~/components/brand/AisleMarker';
import {AislesMenu, AisleDirectoryList} from '~/components/AislesMenu';
import {DEPARTMENTS, VOICE} from '~/lib/brand';
import {focusSiteSearch} from '~/components/SiteSearch';

interface HeaderProps {
  header: HeaderQuery;
  cart: Promise<CartApiQueryFragment | null>;
  isLoggedIn: Promise<boolean>;
  publicStoreDomain: string;
}

type Viewport = 'desktop' | 'mobile';

export function Header({cart}: HeaderProps) {
  return (
    <header className="header">
      <NavLink prefetch="intent" to="/" end aria-label="Aisle 9 — home">
        <AisleMarker variant="header" />
      </NavLink>
      <HeaderMenu viewport="desktop" />
      <HeaderCtas cart={cart} />
    </header>
  );
}

/**
 * Nav comes from brand config, not the store's online-store menus —
 * the storefront is headless and the nav is part of the locked brand system.
 */
export function HeaderMenu({viewport}: {viewport: Viewport}) {
  const className = `header-menu-${viewport}`;
  const {close} = useAside();

  // Mobile: the full store directory as a flat list inside the menu Aside.
  if (viewport === 'mobile') {
    return (
      <nav className={className} role="navigation">
        <AisleDirectoryList onNavigate={close} />
      </nav>
    );
  }

  // Desktop: AISLES mega-menu + the promoted front-of-store departments.
  return (
    <nav className={className} role="navigation">
      <AislesMenu />
      <NavLink
        className="header-menu-item text-signage"
        end
        prefetch="intent"
        to="/pages/gift-guide"
      >
        GIFTS
      </NavLink>
      {DEPARTMENTS.filter((d) => d.handle !== 'new-arrivals').map((item) => (
        <NavLink
          className="header-menu-item"
          end
          key={item.handle}
          prefetch="intent"
          to={item.to}
        >
          {item.title}
        </NavLink>
      ))}
    </nav>
  );
}

function HeaderCtas({cart}: Pick<HeaderProps, 'cart'>) {
  return (
    <nav className="header-ctas" role="navigation">
      <HeaderMenuMobileToggle />
      <SearchToggle />
      <CartToggle cart={cart} />
    </nav>
  );
}

function HeaderMenuMobileToggle() {
  const {open} = useAside();
  return (
    <button
      className="header-menu-mobile-toggle reset"
      onClick={() => open('mobile')}
      aria-label="Open menu"
    >
      <h3>☰</h3>
    </button>
  );
}

function SearchToggle() {
  const navigate = useNavigate();
  return (
    <button
      className="reset header-search-toggle"
      type="button"
      aria-label="Search the store"
      onClick={() => {
        // Jump to the big search bar; the results page has its own box.
        if (!focusSiteSearch()) void navigate('/search');
      }}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="square"
      >
        <circle cx="10" cy="10" r="6.5" />
        <path d="M15 15l6 6" />
      </svg>
      <span>SEARCH</span>
    </button>
  );
}

function CartBadge({count}: {count: number}) {
  const {open} = useAside();
  const {publish, shop, cart, prevCart} = useAnalytics();

  return (
    <a
      className={`basket-link${count > 0 ? ' has-items' : ''}`}
      href="/cart"
      onClick={(e) => {
        e.preventDefault();
        open('cart');
        publish('cart_viewed', {
          cart,
          prevCart,
          shop,
          url: window.location.href || '',
        } as CartViewPayload);
      }}
    >
      {VOICE.basket} <span aria-label={`(items: ${count})`}>({count})</span>
    </a>
  );
}

function CartToggle({cart}: Pick<HeaderProps, 'cart'>) {
  return (
    <Suspense fallback={<CartBadge count={0} />}>
      <Await resolve={cart}>
        <CartBanner />
      </Await>
    </Suspense>
  );
}

function CartBanner() {
  const originalCart = useAsyncValue() as CartApiQueryFragment | null;
  const cart = useOptimisticCart(originalCart);
  return <CartBadge count={cart?.totalQuantity ?? 0} />;
}
