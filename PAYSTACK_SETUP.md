# Paystack Setup

The public test key is used only in the browser via `firebase-config.js`.
The secret test key must never be placed in frontend files or committed to source control.

## Install and deploy Firebase Functions

1. Install Firebase CLI: `npm install -g firebase-tools`
2. Authenticate: `firebase login`
3. Select the project: `firebase use priest-59e5c`
4. Store the secret: `firebase functions:secrets:set PAYSTACK_SECRET_KEY`
5. Enter the Paystack test secret key only when Firebase prompts for it.
6. Install function dependencies: `cd functions && npm install`
7. Deploy: `firebase deploy --only functions,hosting`

## Webhook

Configure this Paystack webhook URL after deployment:

`https://YOUR_REGION-priest-59e5c.cloudfunctions.net/paystackWebhook`

## Security

- The browser only contains the public key.
- Payment initialization occurs in Firebase Functions.
- Firebase Functions validate products and calculate the GHS total.
- Payment success is confirmed by server-side Paystack verification.
- The webhook validates its HMAC signature.
- Duplicate payment events are prevented by updating payment records before order status.

Because an API secret was shared in chat, rotate it in the Paystack dashboard before production use.
