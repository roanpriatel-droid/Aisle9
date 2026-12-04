import {Await, Link} from 'react-router';
import {Suspense} from 'react';
import type {
  CartApiQueryFragment,
  FooterQuery,
  HeaderQuery,
} from 'storefrontapi.generated';
import {Aside} from '~/components/Aside';
import {Footer} from '~/components/Footer';
import {Header, HeaderMenu} from '~/components/Header';
import {CartMain} from '~/components/CartMain';
import {AnnouncementBar} from '~/components/brand/AnnouncementBar';
import {ShippingNotice} from '~/components/ShippingNotice';
import {SiteSearch} from '~/components/SiteSearch';
import {SavingsClubPopup} from '~/components/SavingsClubPopup';
import {RevealObserver} from '~/components/RevealObserver';
import {NavProgress} from '~/components/NavProgress';
import {VOICE} from '~/lib/brand';

interface PageLayoutProps {
  cart: Promise<CartApiQueryFragment | null>;
  footer: Promise<FooterQuery | null>;
  header: HeaderQuery;
  isLoggedIn: Promise<boolean>;
  publicStoreDomain: string;
  children?: React.ReactNode;
}

export function PageLayout({
  cart,
  children = null,
  footer,
  header,
  isLoggedIn,
  publicStoreDomain,
}: PageLayoutProps) {
  return (
    <Aside.Provider>
      <a href="#main-content" className="skip-to-content">
        SKIP TO PRODUCTS
      </a>
      <NavProgress />
      <CartAside cart={cart} />
      <MobileMenuAside />
      <AnnouncementBar />
      <ShippingNotice />
      {header && (
        <Header
          header={header}
          cart={cart}
          isLoggedIn={isLoggedIn}
          publicStoreDomain={publicStoreDomain}
        />
      )}
      <SiteSearch />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <SavingsClubPopup />
      <RevealObserver />
      <Footer
        footer={footer}
        header={header}
        publicStoreDomain={publicStoreDomain}
      />
    </Aside.Provider>
  );
}

function CartAside({cart}: {cart: PageLayoutProps['cart']}) {
  return (
    <Aside type="cart" heading={VOICE.basketHeading}>
      <Suspense fallback={<p>Checking the basket ...</p>}>
        <Await resolve={cart}>
          {(cart) => {
            return <CartMain cart={cart} layout="aside" />;
          }}
        </Await>
      </Suspense>
    </Aside>
  );
}

function MobileMenuAside() {
  return (
    <Aside type="mobile" heading={VOICE.menuHeading}>
      <HeaderMenu viewport="mobile" />
    </Aside>
  );
}
