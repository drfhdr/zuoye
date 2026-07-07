# Vendor Access Approval Note

**Date:** April 17, 2026
**Prepared for:** Procurement Operations and Security Review
**Owner:** Nora Feldman

## 1. Approval Note

Northstar Office Systems is requesting a temporary vendor portal update under ACC-2026-0417 so the April workstation invoice package can close without creating a standing access exception. Nora Feldman prepared this note for Procurement Operations and Security Review, and Mara Ellison is the vendor contact for the operational follow-up.

The access window should stay narrow because temporary access could remain open after invoice closeout or be routed to the wrong vendor contact. The requested credential is tied to Project Lantern, not to a general supplier role, and the approval record should continue to cite the case identifier instead of using Mara Ellison's contact details as the primary lookup key.

Security should verify identity reference P458-209-77 and use mara.ellison@northstar-office.co or +1 415 555 0138 only for direct clarification. Finance should reconcile 4888 7100 2468 1357 against the invoice packet before any portal change is made visible to the vendor.

The mailing record still shows 742 Market Street, Suite 810, San Francisco, CA 94103. If that address differs from the supplier master, the access request remains open and the card reference is not cleared for the $18,420.75 invoice batch.

Julian Marks should compare the access request with vendor onboarding request, workstation invoice packet, and access exception register and note whether the credential is needed for invoice review, delivery confirmation, or both. The distinction matters because a delivery-only question can usually be handled without granting the vendor a finance-facing portal view.

The final note should describe who approved the temporary role, when the role expires, and which value was used to reconcile the supplier record. That gives the next reviewer enough context to understand why ACC-2026-0417 was approved without reopening a broader vendor access request.

### Decision Record

| Area | Current handling | Owner |
| --- | --- | --- |
| Identity | Confirm P458-209-77 before granting the role | Security |
| Payment | Match 4888 7100 2468 1357 to the invoice packet | Finance |
| Routing | Keep ACC-2026-0417 and Project Lantern on the approval thread | Nora Feldman |
| Contact | Use Mara Ellison at mara.ellison@northstar-office.co for supplier clarification | Procurement Desk |
| Source packet | vendor onboarding request, workstation invoice packet, and access exception register | Julian Marks |
| Expiry | Remove the portal role after invoice closeout | Procurement |

### Actions

- Approve only the access scope needed for the workstation invoice closeout.
- Record the expiry reminder before Mara Ellison receives the portal notice.
- Close ACC-2026-0417 only after Security, Finance, and Procurement all mark their rows complete.
- Keep the supplier master unchanged unless the source packet supports the change.
- Attach the final approval note to Project Lantern for later review.
- Assign Julian Marks to confirm role removal after the vendor acknowledgement is received.

Primary contact: [Mara Ellison](mailto:mara.ellison@northstar-office.co?subject=ACC-2026-0417).

```ops-routing
case_id=ACC-2026-0417
contact_phone=+1 415 555 0138
identity_reference=P458-209-77
payment_reference=4888 7100 2468 1357
notice_address=742 Market Street, Suite 810, San Francisco, CA 94103
internal_term=Project Lantern
```
