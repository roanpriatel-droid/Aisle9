import {REGION_BLOCK} from '~/lib/brand';
import {useShippingStatus} from '~/lib/shipping';
import type {CartApiQueryFragment} from 'storefrontapi.generated';
import type {CartLayout} from '~/components/CartMain';
import {CartForm, Money, type OptimisticCart} from '@shopify/hydrogen';
import {useEffect, useId, useRef, useState} from 'react';
import {useFetcher} from 'react-router';

type CartSummaryProps = {
  cart: OptimisticCart<CartApiQueryFragment | null>;
  layout: CartLayout;
};

export function CartSummary({cart, layout}: CartSummaryProps) {
  const className =
    layout === 'page' ? 'cart-summary-page' : 'cart-summary-aside';
  const summaryId = useId();
  const discountsHeadingId = useId();
  const discountCodeInputId = useId();
  const giftCardHeadingId = useId();
  const giftCardInputId = useId();
  const allocations = (cart?.discountAllocations ?? []) as Array<{
    discountedAmount?: {amount?: string | null} | null;
    title?: string | null;
    code?: string | null;
  }>;
  const savings = allocations.reduce(
    (sum, a) => sum + Number(a.discountedAmount?.amount ?? 0),
    0,
  );
  const savingsLabel =
    allocations.find((a) => a.title)?.title?.replace(/\s+—.*$/, '') ??
    (allocations.find((a) => a.code)?.code
      ? `CODE ${allocations.find((a) => a.code)?.code}`
      : 'SAVINGS');

  return (
    <div aria-labelledby={summaryId} className={className}>
      <h4 id={summaryId} className="label-type text-ink/70">RECEIPT PREVIEW</h4>
      <FreeShippingMeter
        subtotal={cart?.cost?.subtotalAmount}
        savings={savings}
      />
      <dl className="receipt-lines">
        <div className="receipt-line">
          <dt>SUBTOTAL</dt>
          <dd>
            {cart?.cost?.subtotalAmount?.amount ? (
              <Money as="span" data={cart?.cost?.subtotalAmount} />
            ) : (
              '—'
            )}
          </dd>
        </div>
        {savings > 0 && cart?.cost?.subtotalAmount?.currencyCode ? (
          <div className="receipt-line receipt-savings">
            <dt>{savingsLabel}</dt>
            <dd>
              −
              <Money
                as="span"
                data={{
                  amount: savings.toFixed(2),
                  currencyCode: cart.cost.subtotalAmount.currencyCode,
                }}
              />
            </dd>
          </div>
        ) : null}
        <div className="receipt-line receipt-total">
          <dt>ESTIMATED TOTAL</dt>
          <dd>
            {cart?.cost?.totalAmount?.amount ? (
              <Money as="span" data={cart.cost.totalAmount} />
            ) : (
              '—'
            )}
          </dd>
        </div>
        <p className="receipt-note">
          Shipping and tax calculated at checkout.
        </p>
      </dl>
      <details
        className="receipt-codes"
        open={(cart?.discountCodes?.length ?? 0) > 0 || undefined}
      >
        <summary>HAVE A CODE?</summary>
        <CartDiscounts
          discountCodes={cart?.discountCodes}
          discountsHeadingId={discountsHeadingId}
          discountCodeInputId={discountCodeInputId}
        />
        <CartGiftCard
          giftCardCodes={cart?.appliedGiftCards}
          giftCardHeadingId={giftCardHeadingId}
          giftCardInputId={giftCardInputId}
        />
      </details>
      <CartCheckoutActions checkoutUrl={cart?.checkoutUrl} />
    </div>
  );
}

const FREE_SHIPPING_THRESHOLD = 100;

/**
 * Progress toward the $100 free-US-shipping threshold, drawn as flat blocks
 * (a loading bar the store bought secondhand). USD carts only.
 */
function FreeShippingMeter({
  subtotal,
  savings = 0,
}: {
  /** Bulk/code savings — Shopify checks the $100 minimum after these. */
  savings?: number;
  // loose shape: optimistic carts make money fields optional
  subtotal?: {amount?: string | null; currencyCode?: string | null};
}) {
  if (!subtotal?.amount || subtotal.currencyCode !== 'USD') return null;
  const amount = parseFloat(subtotal.amount) - savings;
  if (Number.isNaN(amount) || amount <= 0) return null;

  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - amount);
  const SEGMENTS = 10;
  const filled = Math.min(
    SEGMENTS,
    Math.floor((amount / FREE_SHIPPING_THRESHOLD) * SEGMENTS),
  );

  return (
    <div className="mt-2 border-2 border-ink bg-white p-3">
      <p className="label-type text-ink">
        {remaining > 0
          ? `$${remaining.toFixed(2)} MORE FOR FREE US SHIPPING`
          : 'FREE US SHIPPING UNLOCKED'}
      </p>
      <div aria-hidden className="mt-2 flex gap-0.5">
        {Array.from({length: SEGMENTS}).map((_, i) => (
          <span
            key={i}
            className={`h-2.5 flex-1 ${i < filled ? 'bg-signage' : 'bg-ink/15'}`}
          />
        ))}
      </div>
    </div>
  );
}

function CartCheckoutActions({checkoutUrl}: {checkoutUrl?: string}) {
  const {canShip} = useShippingStatus();
  if (!checkoutUrl) return null;
  if (!canShip) {
    return (
      <div className="cart-checkout-actions">
        <p role="alert" className="label-type font-bold text-ink">
          {REGION_BLOCK.cart}
        </p>
        <button className="btn block w-full opacity-50" disabled type="button">
          CHECKOUT UNAVAILABLE
        </button>
      </div>
    );
  }

  return (
    <div className="cart-checkout-actions">
      <a className="btn block" href={checkoutUrl} target="_self">
        PROCEED TO CHECKOUT
      </a>
    </div>
  );
}

function CartDiscounts({
  discountCodes,
  discountsHeadingId,
  discountCodeInputId,
}: {
  discountCodes?: CartApiQueryFragment['discountCodes'];
  discountsHeadingId: string;
  discountCodeInputId: string;
}) {
  const codes: string[] =
    discountCodes
      ?.filter((discount) => discount.applicable)
      ?.map(({code}) => code) || [];
  // Codes don't stack with the bulk ladder; Shopify keeps the bigger saving.
  // Keep the code on the cart (it applies again if the basket shrinks) and say
  // why it isn't counting, instead of dropping it silently.
  const parked: string[] =
    discountCodes
      ?.filter((discount) => !discount.applicable)
      ?.map(({code}) => code) || [];

  return (
    <section aria-label="Discounts">
      {/* Have existing discount, display it with a remove option */}
      <dl hidden={!codes.length}>
        <div>
          <dt id={discountsHeadingId} className="label-type text-ink/70">DISCOUNTS</dt>
          <UpdateDiscountForm>
            <div
              className="cart-discount"
              role="group"
              aria-labelledby={discountsHeadingId}
            >
              <code>{codes?.join(', ')}</code>
              &nbsp;
              <button type="submit" aria-label="Remove discount">
                Remove
              </button>
            </div>
          </UpdateDiscountForm>
        </div>
      </dl>

      {parked.length > 0 && (
        <p className="receipt-note" role="status">
          CODE {parked.join(', ').toUpperCase()} IS ON FILE BUT NOT COUNTING:
          codes don&rsquo;t stack with the bulk ladder, so you get whichever
          saves more. Right now, that&rsquo;s the ladder.
        </p>
      )}

      {/* Show an input to apply a discount */}
      <UpdateDiscountForm discountCodes={[...codes, ...parked]}>
        <div>
          <label htmlFor={discountCodeInputId} className="sr-only">
            Discount code
          </label>
          <input
            id={discountCodeInputId}
            type="text"
            name="discountCode"
            placeholder="DISCOUNT CODE"
          />
          &nbsp;
          <button
            type="submit"
            className="receipt-apply"
            aria-label="Apply discount code"
          >
            APPLY
          </button>
        </div>
      </UpdateDiscountForm>
    </section>
  );
}

function UpdateDiscountForm({
  discountCodes,
  children,
}: {
  discountCodes?: string[];
  children: React.ReactNode;
}) {
  return (
    <CartForm
      route="/cart"
      action={CartForm.ACTIONS.DiscountCodesUpdate}
      inputs={{
        discountCodes: discountCodes || [],
      }}
    >
      {children}
    </CartForm>
  );
}

function CartGiftCard({
  giftCardCodes,
  giftCardHeadingId,
  giftCardInputId,
}: {
  giftCardCodes: CartApiQueryFragment['appliedGiftCards'] | undefined;
  giftCardHeadingId: string;
  giftCardInputId: string;
}) {
  const giftCardCodeInput = useRef<HTMLInputElement>(null);
  const removeButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const previousCardIdsRef = useRef<string[]>([]);
  const giftCardAddFetcher = useFetcher({key: 'gift-card-add'});
  const [removedCardIndex, setRemovedCardIndex] = useState<number | null>(null);

  useEffect(() => {
    if (giftCardAddFetcher.data) {
      if (giftCardCodeInput.current !== null) {
        giftCardCodeInput.current.value = '';
      }
    }
  }, [giftCardAddFetcher.data]);

  useEffect(() => {
    const currentCardIds = giftCardCodes?.map((card) => card.id) || [];

    if (removedCardIndex !== null && giftCardCodes) {
      const focusTargetIndex = Math.min(
        removedCardIndex,
        giftCardCodes.length - 1,
      );
      const focusTargetCard = giftCardCodes[focusTargetIndex];
      const focusButton = focusTargetCard
        ? removeButtonRefs.current.get(focusTargetCard.id)
        : null;

      if (focusButton) {
        focusButton.focus();
      } else if (giftCardCodeInput.current) {
        giftCardCodeInput.current.focus();
      }

      setRemovedCardIndex(null);
    }

    previousCardIdsRef.current = currentCardIds;
  }, [giftCardCodes, removedCardIndex]);

  const handleRemoveClick = (cardId: string) => {
    const index = previousCardIdsRef.current.indexOf(cardId);
    if (index !== -1) {
      setRemovedCardIndex(index);
    }
  };

  return (
    <section aria-label="Gift cards">
      {giftCardCodes && giftCardCodes.length > 0 && (
        <dl>
          <dt id={giftCardHeadingId} className="label-type text-ink/70">GIFT CARDS</dt>
          {giftCardCodes.map((giftCard) => (
            <dd key={giftCard.id} className="cart-discount">
              <RemoveGiftCardForm
                giftCardId={giftCard.id}
                lastCharacters={giftCard.lastCharacters}
                onRemoveClick={() => handleRemoveClick(giftCard.id)}
                buttonRef={(el: HTMLButtonElement | null) => {
                  if (el) {
                    removeButtonRefs.current.set(giftCard.id, el);
                  } else {
                    removeButtonRefs.current.delete(giftCard.id);
                  }
                }}
              >
                <code>***{giftCard.lastCharacters}</code>
                &nbsp;
                <Money data={giftCard.amountUsed} />
              </RemoveGiftCardForm>
            </dd>
          ))}
        </dl>
      )}

      <AddGiftCardForm fetcherKey="gift-card-add">
        <div>
          <label htmlFor={giftCardInputId} className="sr-only">
            Gift card code
          </label>
          <input
            id={giftCardInputId}
            type="text"
            name="giftCardCode"
            placeholder="GIFT CARD CODE"
            ref={giftCardCodeInput}
          />
          &nbsp;
          <button
            type="submit"
            className="receipt-apply"
            disabled={giftCardAddFetcher.state !== 'idle'}
            aria-label="Apply gift card code"
          >
            APPLY
          </button>
        </div>
      </AddGiftCardForm>
    </section>
  );
}

function AddGiftCardForm({
  fetcherKey,
  children,
}: {
  fetcherKey?: string;
  children: React.ReactNode;
}) {
  return (
    <CartForm
      fetcherKey={fetcherKey}
      route="/cart"
      action={CartForm.ACTIONS.GiftCardCodesAdd}
    >
      {children}
    </CartForm>
  );
}

function RemoveGiftCardForm({
  giftCardId,
  lastCharacters,
  children,
  onRemoveClick,
  buttonRef,
}: {
  giftCardId: string;
  lastCharacters: string;
  children: React.ReactNode;
  onRemoveClick?: () => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}) {
  return (
    <CartForm
      route="/cart"
      action={CartForm.ACTIONS.GiftCardCodesRemove}
      inputs={{
        giftCardCodes: [giftCardId],
      }}
    >
      {children}
      &nbsp;
      <button
        type="submit"
        aria-label={`Remove gift card ending in ${lastCharacters}`}
        onClick={onRemoveClick}
        ref={buttonRef}
      >
        Remove
      </button>
    </CartForm>
  );
}
