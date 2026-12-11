# Order Management

## Creating an order record

The support desk lets a signed-in customer create an order with one or more items and a positive total in USD. Each item needs a name of at most 100 characters and a positive whole-number quantity. Check the product names, quantities, and agreed total before submitting.

A new record starts with status PENDING. The backend generates its order number and an internal tracking identifier. Creating this record does not charge money or reserve warehouse stock. Those actions are outside the current support application and need separate confirmation.

## Understanding statuses

- PENDING means the record is awaiting further progress; it is not payment confirmation.
- SHIPPED indicates dispatch in the support record.
- DELIVERED indicates delivery in the support record.
- CANCELLED indicates cancellation in the support record.

There is no separate RETURNED or REFUNDED order status. Support explains returns and financial outcomes in the conversation and verifies them through the separate operational process. Do not infer a payment result solely from an order's status.

## Modifying an order

Order editing supports item names and quantities, the total, status, and tracking information. The desk permits record edits across statuses; it does not automatically lock a shipped order. An edit corrects stored information and does not by itself change a package in transit, a warehouse instruction, or a payment transaction.

For a product or quantity change before dispatch, contact support promptly so fulfillment can confirm whether the change is possible. After dispatch, the cancellation and refund policies determine the next steps. An editable field is not a guarantee that a requested physical change can still happen.

## Tracking and support requests

Use the generated order number when discussing an order. The tracking identifier stored by this application is an internal reference unless support separately verifies it against a real carrier. Do not assume that it can be pasted into a carrier website.

When asking for help, identify the affected item, quantity, and desired resolution. For example, explain whether one of two items was damaged or the entire shipment is missing. Support can then apply the relevant policy without confusing an item-level issue with a full-order cancellation.

Orders belong to their creating customer account. Sign in with that account to view them. This application does not offer an order deletion endpoint; deleting a support conversation leaves its order records intact.
