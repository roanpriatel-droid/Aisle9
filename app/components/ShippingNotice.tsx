import {REGION_BLOCK} from '~/lib/brand';
import {useShippingStatus} from '~/lib/shipping';

/** Full-width notice for visitors whose region we can't ship to. */
export function ShippingNotice() {
  const {canShip, countryName} = useShippingStatus();
  if (canShip) return null;
  return (
    <div
      role="alert"
      className="bg-signage px-4 py-2 text-center text-sm font-bold text-ink"
    >
      {REGION_BLOCK.banner(countryName)}
    </div>
  );
}
