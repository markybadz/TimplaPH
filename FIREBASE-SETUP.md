# Turn on sign-in and sync (Firebase)

Sign-in is optional for users, and the app works without it. Until the `GOOGLE_SERVICES_JSON` secret exists, builds leave sign-in out completely. These steps take about 20 minutes and use the free **Spark** plan (no card needed).

## 1. Create the Firebase project

1. Go to <https://console.firebase.google.com> and sign in with the Google account you use for Play Console.
2. Click **Create a project**, name it `TimplaPH`, and accept the terms. Turn **Google Analytics off** (the app doesn't use it, and this keeps the Data safety form simpler). Click **Create project**.

## 2. Turn on sign-in methods

1. In the left menu, open **Build > Authentication**, then **Get started**.
2. In **Sign-in method**, enable **Email/Password** (only the first switch, not "Email link"), then **Save**.
3. Click **Add new provider > Google**, enable it, pick your email as the **support email**, then **Save**.
4. In **Settings > User actions**, leave "Enable create" and "Enable delete" on, so people can create and delete their own accounts.

## 3. Create the database

1. Open **Build > Firestore Database**, then **Create database**.
2. Pick the location **asia-southeast1 (Singapore)**, which is closest to the Philippines. It can't be changed later.
3. Choose **Start in production mode**, then **Create**.
4. Open the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules) from this repo, then click **Publish**. These rules let each person read and change only their own data.

## 4. Add the two Android apps

The Play Store app and the GitHub test APK have different package names, so Firebase needs both.

1. Click the gear icon > **Project settings**, then under **Your apps** click the Android icon.
2. **App 1 (Google Play):** package name `ph.timpla.app`, nickname `TimplaPH`. Click **Register app**, skip the download and SDK steps for now (click Next until Continue to console).
3. Add its fingerprints. In **Play Console > TimplaPH > Test and release > App integrity > App signing**, copy the **SHA-1** of the **App signing key certificate** and of the **Upload key certificate**. Back in Firebase **Project settings**, select the `ph.timpla.app` app, click **Add fingerprint**, paste the first SHA-1, save, then add the second. Without the app signing SHA-1, Google sign-in fails in the Play Store build.
4. **App 2 (GitHub test APK):** click **Add app > Android**, package name `ph.timpla.app.dev`, nickname `TimplaPH Dev`. Register it, then add this fingerprint (the repo's fixed test-build key in `resources/android-debug.keystore`):

   `46:9E:78:C1:31:2B:3E:DC:44:E0:79:DE:27:B7:26:20:22:F5:2E:1A`

5. Still in **Project settings**, select either Android app and click **google-services.json** to download it. Download it **after** adding both apps and all fingerprints, so the file includes everything.

## 5. Give the file to GitHub

1. Open the repo on GitHub: **Settings > Secrets and variables > Actions > New repository secret**.
2. Name: `GOOGLE_SERVICES_JSON`. Value: open `google-services.json` in a text editor, copy **all** of it, and paste it. Click **Add secret**.
3. The next build on `main` (or a re-run of the latest **Build Android APK** run) includes sign-in. The build log shows `Firebase project timplaph-... apps: ph.timpla.app, ph.timpla.app.dev`. If an app is missing, the build stops and says which one.

The file is not secret in the password sense (it ships inside every app), but keeping it out of the public repo avoids abuse of the project.

## 6. Test

1. Install the new test APK (the first time, uninstall the old **TimplaPH Dev** first, because the test-build key changed).
2. Open **About > Sign in to sync**. Try **Continue with Google**, and **Create account** with an email.
3. Save a recipe, then sign in on a second phone with the same account. The heart should appear there within a few seconds of opening the app.
4. Check **Firebase > Firestore Database > Data**: there is one document per person under `users`.
5. Try **Delete my account**. The document and the user under **Authentication > Users** disappear.

## Handling deletion requests sent by email

The account deletion page tells people they can email you. When someone does:

1. In **Authentication > Users**, search their email and copy the **User UID**.
2. In **Firestore Database > Data > users**, open the document with that UID and click **Delete document**.
3. Back in **Authentication > Users**, click the three dots on that user > **Delete account**.
4. Reply to say it is done. Do it within 30 days.

## Google Play Console changes (required before the sign-in build goes out)

Do these when you upload the first build with sign-in. Play reviews them with the release.

### Data safety (Policy and programs > App content > Data safety)

1. **Data collection and security**
   - Does your app collect or share any of the required user data types? **Yes**
   - Is all of the user data collected by your app encrypted in transit? **Yes**
   - Which of the following methods of account creation does your app support? Tick **Username and password** and **OAuth** (Google sign-in).
   - Delete account URL: `https://github.com/markybadz/TimplaPH/blob/main/ACCOUNT-DELETION.md`
   - Do you provide a way for users to request that some or all of their data is deleted, without requiring them to delete their account? **No** (signing out and deleting the account covers it).
2. **Data types.** Tick these, and for each one answer: **Collected** yes, **Shared** no, **Processed ephemerally** no, **Required or optional:** users can choose whether this data is collected, **Purposes:** App functionality and Account management.
   - Personal info > **Name** (from Google sign-in)
   - Personal info > **Email address**
   - Personal info > **User IDs**
   - App activity > **App interactions** (ticked-off ingredients and steps)
   - App activity > **Other user-generated content** (saved recipes and grocery list)
3. Review the summary and **Save**, then submit.

### App access (Policy and programs > App content > App access)

Keep **All functionality is available without special access**, since sign-in is optional.

### Privacy policy

Same URL as before. It now covers sign-in, Firebase and deletion.

## iOS (later)

iOS builds leave sign-in out for now. Before an App Store release: add an iOS app in Firebase (bundle ID `ph.timpla.app`), add `GoogleService-Info.plist` to the Xcode project, add the `REVERSED_CLIENT_ID` URL scheme, and stop removing the Firebase plugins in `.github/workflows/ios.yml`. Apple also requires **Sign in with Apple** when an app offers Google sign-in.
