import React from 'react';
import { getWarrantyStatus, warrantyLabel } from '../../utils/warranty.js';

function WarrantyBadge({ warrantyMonths, warrantyExpiry }) {
  const { status } = getWarrantyStatus(warrantyMonths, warrantyExpiry);
  return (
    <span className={`badge badge-dot badge-warranty-${status}`}>
      {warrantyLabel(warrantyMonths, warrantyExpiry)}
    </span>
  );
}

export default WarrantyBadge;
