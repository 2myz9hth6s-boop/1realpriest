# PRIEST Administrator Setup

The designated administrator is `1realpriest81@gmail.com`. Firebase Authentication verifies the account identity; Firestore and Storage rules also allow this email to perform administrator operations. Customers cannot assign themselves the `admin` role through their profile or Firestore.

Signing in with this account from the storefront automatically opens `/admin.html`. The separate admin link is hidden from customer account panels.

## Initial administrator

1. Create the administrator account through normal Firebase Authentication.
2. Copy the Firebase Authentication UID.
3. From a trusted machine with Firebase Admin credentials, run:

```js
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

initializeApp({ credential: applicationDefault() });
getAuth().setCustomUserClaims("ADMIN_AUTH_UID", { admin: true });
```

4. Sign out and sign in again so Firebase refreshes the custom claim.
5. Open `https://YOUR_SITE/admin.html`.

After the first administrator exists, that administrator can call the `setAdminRole` Cloud Function to grant or revoke administrator access for other users. The function checks `request.auth.token.admin` on the server and prevents customer self-promotion.

Never expose Firebase service-account credentials in the frontend or GitHub repository.
