import {useRouteLoaderData} from 'react-router';
import {NO_SHIPPING_COUNTRIES} from '~/lib/brand';

export type ShippingStatus = {country: string; canShip: boolean};

/** Fail-open: unknown means shippable, so a Shopify hiccup never blocks sales. */
export function computeShippingStatus(
  country: string,
  sellable: string[] | null,
): ShippingStatus {
  const notSold = sellable ? !sellable.includes(country) : false;
  const noRate = NO_SHIPPING_COUNTRIES.includes(country);
  return {country, canShip: !(notSold || noRate)};
}

export function useShippingStatus(): ShippingStatus & {countryName: string} {
  const root = useRouteLoaderData('root') as
    | {shipping?: ShippingStatus}
    | undefined;
  const s = root?.shipping ?? {country: 'US', canShip: true};
  let countryName = s.country;
  try {
    countryName =
      new Intl.DisplayNames(['en'], {type: 'region'}).of(s.country) ?? s.country;
  } catch {
    // Intl.DisplayNames unavailable — fall back to the ISO code.
  }
  return {...s, countryName: countryName.toUpperCase()};
}
