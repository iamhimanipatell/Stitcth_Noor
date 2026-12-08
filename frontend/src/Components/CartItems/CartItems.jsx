import React, { useContext, useMemo, useState } from 'react';
import './CartItems.css';
import { ShopContext } from '../../Context/ShopContext';
import remove_icon from '../Assets/cart_cross_icon.png';
import { COUPONS, calculateCartTotals } from './couponUtils';
import CheckoutModal from './CheckoutModal';

const CartItems = () => {
  const { all_product, cartItems, removeFromCart } = useContext(ShopContext);

  const [promoInput, setPromoInput] = useState('');
  const [appliedCode, setAppliedCode] = useState('');
  const [attemptedCode, setAttemptedCode] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const activeTotals = useMemo(
    () => calculateCartTotals(all_product, cartItems, appliedCode),
    [all_product, cartItems, appliedCode]
  );

  // Evaluate attempted code if user submitted one that wasn't eligible yet
  const feedbackTotals = useMemo(() => {
    if (!attemptedCode) return activeTotals;
    return calculateCartTotals(all_product, cartItems, attemptedCode);
  }, [all_product, cartItems, attemptedCode, activeTotals]);

  const applyPromoCode = (rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase();
    setCheckoutError('');
    setPromoInput(code);

    if (!code) {
      setAppliedCode('');
      setAttemptedCode('');
      return;
    }

    const preview = calculateCartTotals(all_product, cartItems, code);
    if (preview.appliedCoupon) {
      setAppliedCode(code);
      setAttemptedCode('');
    } else {
      setAttemptedCode(code);
    }
  };

  const handlePromoSubmit = (e) => {
    e.preventDefault();
    applyPromoCode(promoInput);
  };

  const handleRemoveCoupon = () => {
    setAppliedCode('');
    setAttemptedCode('');
    setPromoInput('');
  };

  const handleProceedToCheckout = () => {
    if (activeTotals.totalQuantity === 0) {
      setCheckoutError('Your cart is empty. Add at least 1 item to proceed to payment.');
      return;
    }
    setCheckoutError('');
    setIsCheckoutOpen(true);
  };

  return (
    <div className='cartitems'>
      <div className="cartitems-format-main">
        <p>Products</p>
        <p>Title</p>
        <p>Price</p>
        <p>Quantity</p>
        <p>Total</p>
        <p>Remove</p>
      </div>
      <hr />

      <div>
        {all_product.map((e) => {
          if (cartItems[e.id] > 0) {
            return (
              <div key={e.id}>
                <div className="cartitems-format">
                  <img src={e.image} alt={e.name} className='carticon-product-icon' />
                  <p>{e.name}</p>
                  <p>₹{e.new_price}</p>
                  <button type="button" className='cartitems-quantity'>
                    {cartItems[e.id]}
                  </button>
                  <p>₹{e.new_price * cartItems[e.id]}</p>
                  <img
                    src={remove_icon}
                    onClick={() => removeFromCart(e.id)}
                    alt='remove'
                    className='cartitems-remove-icon'
                  />
                </div>
                <hr />
              </div>
            );
          }
          return null;
        })}
      </div>

      <div className="cartitems-down">
        <div className="cartitems-total">
          <h1>Cart Total</h1>
          <div>
            <div className="cartitems-total-item">
              <p>Subtotal</p>
              <p>₹{activeTotals.subtotal.toFixed(2)}</p>
            </div>
            <hr />
            <div className="cartitems-total-item">
              <p>Shipping Fee</p>
              <p>Free</p>
            </div>
            {activeTotals.appliedCoupon && (
              <>
                <hr />
                <div className="cartitems-total-item cartitems-discount-row">
                  <p>
                    Coupon ({activeTotals.appliedCoupon.code})
                    <button
                      type="button"
                      className="cartitems-coupon-remove"
                      onClick={handleRemoveCoupon}
                    >
                      Remove
                    </button>
                  </p>
                  <p>-₹{activeTotals.discount.toFixed(2)}</p>
                </div>
              </>
            )}
            <hr />
            <div className="cartitems-total-item">
              <h3>Total</h3>
              <h3>₹{activeTotals.finalTotal.toFixed(2)}</h3>
            </div>
          </div>
          {checkoutError && <p className="cartitems-checkout-error">{checkoutError}</p>}
          <button type="button" onClick={handleProceedToCheckout}>
            PROCEED TO CHECKOUT
          </button>
        </div>

        <div className="cartitems-promocode">
          <p>If you have a promo code, enter it here</p>
          <form className="cartitems-promobox" onSubmit={handlePromoSubmit}>
            <input
              type='text'
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              placeholder='Enter promo code (e.g. BUY2FOR99)'
              aria-label='Promo code'
            />
            <button type="submit">Submit</button>
          </form>

          {activeTotals.appliedCoupon && !feedbackTotals.couponError && (
            <p className="cartitems-coupon-success">
              Coupon <strong>{activeTotals.appliedCoupon.code}</strong> applied! You saved ₹
              {activeTotals.discount.toFixed(2)}.
            </p>
          )}

          {feedbackTotals.couponError && (
            <p className="cartitems-coupon-error">{feedbackTotals.couponError}</p>
          )}

          <div className="cartitems-offers">
            <p className="cartitems-offers-title">Available Bundle Offers</p>
            <div className="cartitems-offers-list">
              {Object.values(COUPONS).map((coupon) => {
                const isApplied = activeTotals.appliedCoupon?.code === coupon.code;
                return (
                  <div
                    key={coupon.code}
                    className={`cartitems-offer-card ${isApplied ? 'is-applied' : ''}`}
                  >
                    <div className="cartitems-offer-info">
                      <span className="cartitems-offer-code">{coupon.code}</span>
                      <strong>{coupon.title}</strong>
                      <small>{coupon.description}</small>
                    </div>
                    <button
                      type="button"
                      className="cartitems-offer-btn"
                      onClick={() =>
                        isApplied ? handleRemoveCoupon() : applyPromoCode(coupon.code)
                      }
                    >
                      {isApplied ? 'Applied ✓' : 'Apply'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={activeTotals.items}
        subtotal={activeTotals.subtotal}
        appliedCoupon={activeTotals.appliedCoupon}
        discount={activeTotals.discount}
        finalTotal={activeTotals.finalTotal}
      />
    </div>
  );
};

export default CartItems;
