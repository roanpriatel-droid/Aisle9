import {type FetcherWithComponents} from 'react-router';
import {CartForm, type OptimisticCartLineInput} from '@shopify/hydrogen';
import {REGION_BLOCK} from '~/lib/brand';
import {useShippingStatus} from '~/lib/shipping';

export function AddToCartButton({
  analytics,
  children,
  disabled,
  lines,
  onClick,
}: {
  analytics?: unknown;
  children: React.ReactNode;
  disabled?: boolean;
  lines: Array<OptimisticCartLineInput>;
  onClick?: () => void;
}) {
  const {canShip} = useShippingStatus();
  return (
    <CartForm route="/cart" inputs={{lines}} action={CartForm.ACTIONS.LinesAdd}>
      {(fetcher: FetcherWithComponents<any>) => (
        <>
          <input
            name="analytics"
            type="hidden"
            value={JSON.stringify(analytics)}
          />
          <button
            className="btn w-full disabled:cursor-not-allowed disabled:opacity-50"
            type="submit"
            onClick={onClick}
            disabled={!canShip || (disabled ?? fetcher.state !== 'idle')}
          >
            {canShip ? children : REGION_BLOCK.addToCart}
          </button>
        </>
      )}
    </CartForm>
  );
}
