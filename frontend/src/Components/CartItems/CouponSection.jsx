import React from "react";
import { COUPONS } from "./couponUtils";

const CouponSection = ({
  promoInput,
  onPromoInputChange,
  onSubmitPromo,
  onApplyCoupon,
  onRemoveCoupon,
  appliedCoupon,
  discount,
  couponError,
  totalQuantity,
}) => {
  return (
    <div className="cartitems-promocode">
      <p>If you have a promo code, enter it here</p>
      <form className="cartitems-promobox" onSubmit={onSubmitPromo}>
        <input
          type="text"
          value={promoInput}
          onChange={(e) => onPromoInputChange(e.target.value)}
          placeholder="Enter promo code (e.g. BUY2FOR100)"
          aria-label="Promo code"
        />
        <button type="submit">Submit</button>
      </form>

      {appliedCoupon && !couponError && (
        <p className="cartitems-coupon-success">
          Coupon <strong>{appliedCoupon.code}</strong> applied!{" "}
          {discount > 0
            ? `You saved $${discount.toFixed(2)}.`
            : `Your items are already under the $${appliedCoupon.bundlePrice} bundle cap.`}
        </p>
      )}

      {couponError && <p className="cartitems-coupon-error">{couponError}</p>}

      <div className="cartitems-offers">
        <p className="cartitems-offers-title">Available Coupon Offers</p>
        <div className="cartitems-offers-list">
          {Object.values(COUPONS).map((coupon) => {
            const isApplied = appliedCoupon?.code === coupon.code;
            const isEligible = totalQuantity >= coupon.minItems;
            return (
              <div
                key={coupon.code}
                className={`cartitems-offer-card ${isApplied ? "is-applied" : ""}`}
              >
                <div className="cartitems-offer-info">
                  <span className="cartitems-offer-code">{coupon.code}</span>
                  <strong>{coupon.title}</strong>
                  <small>
                    {coupon.description}{" "}
                    {!isEligible && `(Requires ${coupon.minItems}+ items — you have ${totalQuantity})`}
                  </small>
                </div>
                <button
                  type="button"
                  className="cartitems-offer-btn"
                  onClick={() =>
                    isApplied ? onRemoveCoupon() : onApplyCoupon(coupon.code)
                  }
                >
                  {isApplied ? "Applied ✓" : "Apply"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CouponSection;
