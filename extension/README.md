# TabZero Chrome extension

The extension saves the page in your active Chrome tab to the same Firebase library used by the TabZero website.

## Install it in Chrome

1. Open the [TabZero GitHub repository](https://github.com/Jayden-12L/tabzero).
2. Click **Code → Download ZIP**, then extract the ZIP.
3. In Chrome, open `chrome://extensions`.
4. Turn on **Developer mode**.
5. Click **Load unpacked**.
6. Choose the **extension** folder inside the extracted repository.
7. Pin TabZero from Chrome's Extensions menu if you want quick access.

## First use

1. Click the TabZero extension icon.
2. Sign in with the same email and password you use on the TabZero website.
3. The current webpage will appear in the popup.
4. Optionally add a note or choose a collection.
5. Click **Save to TabZero**.

Saved links should appear in the website's library after it refreshes.

## Notes

- This first version is for Chrome desktop.
- It only saves normal webpages with `http://` or `https://` addresses. Browser-internal pages cannot be saved.
- The extension uses the Firebase Authentication and Firestore REST APIs, so it does not load remote JavaScript libraries.
- Sign-in refresh credentials are stored in Chrome's extension storage. Signing out removes the stored refresh credential.
- To update the extension after a code change, return to `chrome://extensions` and click the refresh icon on the TabZero extension card.
