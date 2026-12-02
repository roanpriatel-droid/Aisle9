import {Analytics, getShopAnalytics, useNonce} from '@shopify/hydrogen';
import {
  Outlet,
  useRouteError,
  isRouteErrorResponse,
  type ShouldRevalidateFunction,
  Links,
  Meta,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from 'react-router';
import type {Route} from './+types/root';
import favicon from '~/assets/favicon.svg';
import {computeShippingStatus} from '~/lib/shipping';
import {FOOTER_QUERY, HEADER_QUERY} from '~/lib/fragments';
import resetStyles from '~/styles/reset.css?url';
import appStyles from '~/styles/app.css?url';
import tailwindCss from './styles/tailwind.css?url';
import {PageLayout} from './components/PageLayout';
import {SiteJsonLd} from './components/StructuredData';
import {ALL_AISLES} from '~/lib/brand';

export type RootLoader = typeof loader;

/**
 * This is important to avoid re-fetching root queries on sub-navigations
 */
export const shouldRevalidate: ShouldRevalidateFunction = ({
  formMethod,
  currentUrl,
  nextUrl,
}) => {
  // revalidate when a mutation is performed e.g add to cart, login...
  if (formMethod && formMethod !== 'GET') return true;

  // revalidate when manually revalidating via useRevalidator
  if (currentUrl.toString() === nextUrl.toString()) return true;

  // Defaulting to no revalidation for root loader data to improve performance.
  // When using this feature, you risk your UI getting out of sync with your server.
  // Use with caution. If you are uncomfortable with this optimization, update the
  // line below to `return defaultShouldRevalidate` instead.
  // For more details see: https://remix.run/docs/en/main/route/should-revalidate
  return false;
};

/**
 * The main and reset stylesheets are added in the Layout component
 * to prevent a bug in development HMR updates.
 *
 * This avoids the "failed to execute 'insertBefore' on 'Node'" error
 * that occurs after editing and navigating to another page.
 *
 * It's a temporary fix until the issue is resolved.
 * https://github.com/remix-run/remix/issues/9242
 */
export function links() {
  return [
    {
      rel: 'preconnect',
      href: 'https://cdn.shopify.com',
    },
    {
      rel: 'preconnect',
      href: 'https://shop.app',
    },
    {rel: 'icon', type: 'image/svg+xml', href: favicon},
  ];
}

export async function loader(args: Route.LoaderArgs) {
  // Start fetching non-critical data without blocking time to first byte
  const deferredData = loadDeferredData(args);

  // Await the critical data required to render initial state of the page
  const criticalData = await loadCriticalData(args);

  const {storefront, env} = args.context;

  return {
    ...deferredData,
    ...criticalData,
    origin: new URL(args.request.url).origin,
    publicStoreDomain: env.PUBLIC_STORE_DOMAIN,
    shop: getShopAnalytics({
      storefront,
      publicStorefrontId: env.PUBLIC_STOREFRONT_ID,
    }),
    consent: {
      // Oxygen may not define PUBLIC_CHECKOUT_DOMAIN; checkout runs on the
      // store's myshopify domain, so fall back to it (consent/analytics need it).
      checkoutDomain: env.PUBLIC_CHECKOUT_DOMAIN || env.PUBLIC_STORE_DOMAIN,
      storefrontAccessToken: env.PUBLIC_STOREFRONT_API_TOKEN,
      withPrivacyBanner: false,
      // localize the privacy banner
      country: args.context.storefront.i18n.country,
      language: args.context.storefront.i18n.language,
    },
  };
}

/**
 * Load data necessary for rendering content above the fold. This is the critical data
 * needed to render the page. If it's unavailable, the whole page should 400 or 500 error.
 */
async function loadCriticalData({context}: Route.LoaderArgs) {
  const {storefront} = context;

  const [header, sellable] = await Promise.all([
    storefront.query(HEADER_QUERY, {
      cache: storefront.CacheLong(),
      variables: {
        headerMenuHandle: 'main-menu', // Adjust to your header menu handle
      },
    }),
    // Countries Shopify will sell to (cached). Used to warn visitors from
    // regions we can't ship to before they hit a dead-end checkout.
    storefront
      .query(SELLABLE_COUNTRIES_QUERY, {cache: storefront.CacheLong()})
      .then(
        (d: unknown) =>
          (
            d as {
              localization?: {availableCountries?: Array<{isoCode: string}>};
            }
          ).localization?.availableCountries?.map((c) => c.isoCode) ?? null,
      )
      .catch(() => null),
  ]);

  return {
    header,
    shipping: computeShippingStatus(storefront.i18n.country, sellable),
  };
}

/**
 * Load data for rendering content below the fold. This data is deferred and will be
 * fetched after the initial page load. If it's unavailable, the page should still 200.
 * Make sure to not throw any errors here, as it will cause the page to 500.
 */
function loadDeferredData({context}: Route.LoaderArgs) {
  const {storefront, customerAccount, cart} = context;

  // defer the footer query (below the fold)
  const footer = storefront
    .query(FOOTER_QUERY, {
      cache: storefront.CacheLong(),
      variables: {
        footerMenuHandle: 'footer', // Adjust to your footer menu handle
      },
    })
    .catch((error: Error) => {
      // Log query errors, but don't throw them so the page can still render
      console.error(error);
      return null;
    });

  // Best-selling products for the cart-drawer cross-sell (one-tap add).
  // Cached long; the drawer filters out items already in the cart.
  const cartRecommendations = storefront
    .query(CART_RECOMMENDATIONS_QUERY, {cache: storefront.CacheLong()})
    .then((res) => res?.products?.nodes ?? [])
    .catch((error: Error) => {
      console.error(error);
      return [];
    });

  return {
    cart: cart.get(),
    isLoggedIn: customerAccount.isLoggedIn(),
    footer,
    cartRecommendations,
  };
}

const CART_RECOMMENDATIONS_QUERY = `#graphql
  fragment CartRecProduct on Product {
    id
    title
    handle
    featuredImage { id url altText width height }
    priceRange { minVariantPrice { amount currencyCode } }
    selectedOrFirstAvailableVariant(selectedOptions: [], ignoreUnknownOptions: true) {
      id
      availableForSale
      price { amount currencyCode }
    }
  }
  query CartRecommendations($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
    products(first: 8, sortKey: BEST_SELLING, query: "-tag:adults-only") {
      nodes { ...CartRecProduct }
    }
  }
` as const;

export function Layout({children}: {children?: React.ReactNode}) {
  const nonce = useNonce();

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <meta name="theme-color" content="#1A1A1A" />
        <link rel="apple-touch-icon" href={favicon} />
        <link rel="mask-icon" href={favicon} color="#CC2229" />
        <link rel="stylesheet" href={tailwindCss}></link>
        <link rel="stylesheet" href={resetStyles}></link>
        <link rel="stylesheet" href={appStyles}></link>
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export default function App() {
  const data = useRouteLoaderData<RootLoader>('root');

  if (!data) {
    return <Outlet />;
  }

  return (
    <Analytics.Provider
      cart={data.cart}
      shop={data.shop}
      consent={data.consent}
    >
      <SiteJsonLd />
      <PageLayout {...data}>
        <Outlet />
      </PageLayout>
    </Analytics.Provider>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  let errorMessage = 'Unknown error';
  let errorStatus = 500;

  if (isRouteErrorResponse(error)) {
    errorMessage = error?.data?.message ?? error.data;
    errorStatus = error.status;
  } else if (error instanceof Error) {
    errorMessage = error.message;
  }

  const notFound = errorStatus === 404;

  if (notFound) return <NotFoundAisle />;

  return (
    <div className="route-error mx-auto flex max-w-2xl flex-col items-start gap-4 px-4 py-20">
      <p className="label-type text-ink/70">{`STORE ERROR · CODE ${errorStatus}`}</p>
      <h1 className="sign-type text-4xl">SOMETHING FELL OFF A SHELF.</h1>
      <p className="text-ink/70">
        An associate has been notified. The associate is also us.
      </p>
      {errorMessage && (
        <fieldset className="w-full border-2 border-ink p-3">
          <pre className="overflow-x-auto text-xs">{errorMessage}</pre>
        </fieldset>
      )}
      <a className="btn" href="/">
        RETURN TO FRONT OF STORE
      </a>
    </div>
  );
}

/** 404 — the aisle is closed for cleaning. Search + the directory to recover. */
function NotFoundAisle() {
  return (
    <div className="not-found mx-auto max-w-7xl px-4 py-20 sm:py-28">
      <div className="not-found-sign">
        <span className="not-found-cone" aria-hidden>
          ▲
        </span>
        <span className="eyebrow">CAUTION · WET FLOOR · CODE 404</span>
      </div>
      <h1 className="display-xl mt-8">
        This aisle is closed
        <br />
        for cleaning.
      </h1>
      <p className="mt-6 max-w-xl text-lg text-ink/70">
        Whatever you were looking for did not ring up. It may be discontinued,
        mis-shelved, or something you imagined. Try a price check, or pick an
        open aisle.
      </p>
      <form action="/search" method="get" className="not-found-search">
        <label htmlFor="nf-q" className="sr-only">
          Search the shelves
        </label>
        <input
          id="nf-q"
          name="q"
          type="search"
          placeholder="SEARCH THE SHELVES"
          autoComplete="off"
        />
        <button type="submit" className="btn">
          PRICE CHECK
        </button>
      </form>
      <ul className="not-found-aisles">
        {ALL_AISLES.map((a) => (
          <li key={a.handle}>
            <a href={`/collections/${a.handle}`}>
              <span>{a.n}</span>
              {a.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SELLABLE_COUNTRIES_QUERY = `
  query SellableCountries {
    localization {
      availableCountries {
        isoCode
      }
    }
  }
` as const;
