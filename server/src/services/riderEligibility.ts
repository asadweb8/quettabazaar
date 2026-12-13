type RiderVerificationState = {
  status?: string;
  verificationStatus?: string;
  identityStatus?: string;
  licenceStatus?: string;
  paymentStatus?: string;
};

export function hasCompleteRiderVerification(rider: RiderVerificationState): boolean {
  return (
    rider.status === 'APPROVED' &&
    rider.verificationStatus === 'VERIFIED' &&
    rider.identityStatus === 'APPROVED' &&
    rider.licenceStatus === 'APPROVED' &&
    rider.paymentStatus === 'APPROVED'
  );
}
