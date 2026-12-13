import React from 'react';
import CustomerApp from '../../../real_photography_across_quettabazaar_homepage_shops';

/**
 * CustomerPortal component for route `/`.
 * Hosts the complete, professional QuettaBazaar Customer Storefront.
 * Provides browsing, shop pages, categories, search, shopping cart,
 * Cash on Delivery checkout, real-time 8-stage order tracking,
 * and immediate customer registration & login.
 */
export function CustomerPortal() {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <CustomerApp />
    </div>
  );
}

export default CustomerPortal;
