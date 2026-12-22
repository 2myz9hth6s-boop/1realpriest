# Firebase Hosting Deployment

The workspace is linked to Firebase project `priest-59e5c`.

## 1. Install Node.js

Approve the Windows administrator prompt shown by:

```powershell
winget install --id OpenJS.NodeJS.LTS --exact
```

Restart the terminal after installation.

## 2. Install and authenticate Firebase CLI

```powershell
npm install -g firebase-tools
firebase login
firebase use priest-59e5c
firebase deploy --only hosting
```

The temporary Firebase Hosting URL will be shown after deployment.

## 3. Connect realpriest.com

1. Open Firebase Console: `https://console.firebase.google.com/project/priest-59e5c/hosting/sites`
2. Add a custom domain.
3. Enter `realpriest.com`.
4. Firebase will provide DNS records.
5. Add those records at your domain registrar/DNS provider.
6. Return to Firebase and verify the domain.

For both `realpriest.com` and `www.realpriest.com`, keep Firebase's DNS verification and A/AAAA records for the final domain configuration.

## 4. Deploy future changes

```powershell
firebase deploy --only hosting
```
