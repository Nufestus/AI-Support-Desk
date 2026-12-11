# Account Management

## Creating an account

Register with a username, an email address, and a password. Usernames must contain between 3 and 30 characters. Passwords must contain between 8 and 128 characters. The backend validates the submitted email address and normalizes it by trimming surrounding spaces and converting it to lowercase.

Use an email address you control and a password you do not reuse elsewhere. Do not send your password in a support conversation. If registration or sign-in fails, check the displayed validation message and the details you entered before trying again.

## Signing in and sessions

Signing in creates a session carried by an HttpOnly browser cookie. The server rejects sessions after seven days. The browser cookie is a session cookie, so browser behavior may remove it when a browsing session ends; seven days is not a promise that every browser will remain signed in that long.

Signing out ends the current session. The backend also provides a way to revoke all of your sessions. Avoid sharing an authenticated browser on a public device. If you suspect unauthorized access, sign out, use any available session revocation control, and contact support without sharing credentials.

## Profile information and recovery

The current profile view displays your account name and email address. Self-service profile editing and password-reset endpoints have not been implemented. Support should explain this limitation clearly rather than directing you to a nonexistent reset link or claiming that chat can change your password.

For an account access problem, contact support through an available channel and describe the issue without supplying secrets. Any identity verification or recovery must follow a separately verified process. A conversation alone does not prove ownership of another account.

## Access to orders and conversations

Your signed-in account scopes access to your own order records and support conversations. A customer must not receive another customer's order history by guessing an identifier. Share your own order number when requesting help; it helps support identify the record without exposing login information.

Removing a conversation deletes that conversation and its associated messages. It does not delete your account or cancel an order. Account deletion is not currently a self-service feature in this application. Contact support to discuss a data request; do not treat a chat reply as confirmation that records have been erased.
