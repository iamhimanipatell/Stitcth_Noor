import React, { useContext, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './CartItems.css';
import { ShopContext } from '../../Context/ShopContext';
import remove_icon from '../Assets/cart_cross_icon.png';
import { calculateCartTotals } from './couponUtils';
import CouponSection from './CouponSection';

const CartItems = () => {
  const {
    all_product,
    cartItems,
    removeFromCart,
    appliedPromoCode = '',
    setAppliedPromoCode,
  } = useContext(ShopContext);
  const navigate = useNavigate();

  const [localPromo, setLocalPromo] = useState(appliedPromoCode);
  const effectiveAppliedCode = setAppliedPromoCode ? appliedPromoCode : localPromo;
  const updateAppliedCode = (code) => {
    if (setAppliedPromoCode) setAppliedPromoCode(code);
    setLocalPromo(code);
  };

  const [promoInput, setPromoInput] = useState(effectiveAppliedCode);
  const [attemptedCode, setAttemptedCode] = useState('');
  const [checkoutError, setCheckoutError] = useState('');

  const activeTotals = useMemo(
    () => calculateCartTotals(all_product, cartItems, effectiveAppliedCode),
    [all_product, cartItems, effectiveAppliedCode]
  );

  const feedbackTotals = useMemo(() => {
    if (!attemptedCode) return activeTotals;
    return calculateCartTotals(all_product, cartItems, attemptedCode);
  }, [all_product, cartItems, attemptedCode, activeTotals]);

  const applyPromoCode = (rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase();
    setCheckoutError('');
    setPromoInput(code);

    if (!code) {
      updateAppliedCode('');
      setAttemptedCode('');
      return;
    }

    const preview = calculateCartTotals(all_product, cartItems, code);
    if (preview.appliedCoupon) {
      updateAppliedCode(code);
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
    updateAppliedCode('');
    setAttemptedCode('');
    setPromoInput('');
  };

  const handleProceedToCheckout = () => {
    if (activeTotals.totalQuantity === 0) {
      setCheckoutError('Your cart is empty. Add at least 1 item to proceed to checkout.');
      return;
    }
    setCheckoutError('');
    navigate('/checkout');
    window.scrollTo?.(0, 0);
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
                  <p>${e.new_price}</p>
                  <button type="button" className='cartitems-quantity'>
                    {cartItems[e.id]}
                  </button>
                  <p>${e.new_price * cartItems[e.id]}</p>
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
              <p>${activeTotals.subtotal.toFixed(2)}</p>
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
                  <p>-${activeTotals.discount.toFixed(2)}</p>
                </div>
              </>
            )}
            <hr />
            <div className="cartitems-total-item">
              <h3>Total</h3>
              <h3>${activeTotals.finalTotal.toFixed(2)}</h3>
            </div>
          </div>
          {checkoutError && <p className="cartitems-checkout-error">{checkoutError}</p>}
          <button type="button" onClick={handleProceedToCheckout}>
            PROCEED TO CHECKOUT
          </button>
        </div>

        <CouponSection
          promoInput={promoInput}
          onPromoInputChange={setPromoInput}
          onSubmitPromo={handlePromoSubmit}
          onApplyCoupon={applyPromoCode}
          onRemoveCoupon={handleRemoveCoupon}
          appliedCoupon={activeTotals.appliedCoupon}
          discount={activeTotals.discount}
          couponError={feedbackTotals.couponError}
          totalQuantity={activeTotals.totalQuantity}
        />
      </div>
    </div>
  );
};

export default CartItems;
