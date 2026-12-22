# PRIEST Administrator Setup

Administrators must be assigned by a server administrator using Firebase Admin SDK custom claims. Customers cannot assign the `admin` role through the website or Firestore.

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
