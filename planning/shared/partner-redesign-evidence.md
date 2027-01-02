# Partner workspace redesign: evidence

Scope: the [redesign plan](partner-redesign-plan.md) in the Vue application, under the [D51 exception](decisions.md#exception-to-r2-partner-workspace-redesign-in-vue-2027-01-02). One section per step. Nothing is deployed.

## B1: plain names, no dead cards (2027-01-02)

Branch `vue/partner-remove-placeholders`, from `main` at `d16c3583`. Frontend only: no route, server, permission or database change.

| Partner name before | Now |
|---|---|
| My leads | Leads |
| Contacts and reminders | Contacts |
| Onboarding requests | Onboarding |
| Automation and approvals, Automation preferences | Follow-ups |
| Private invoice drafts | Invoices |
| Manual payment records | Payments |
| Pilot entitlements | Plan |

- **Leads page:** the "Expected this month" and "Commissions earned" tiles, the "Today's next best actions" card and the Autopilot card are gone. They showed no data and their switches did nothing. The two cards are also gone from Professional's Client leads (P3). Open pipeline, Rewards earned and the brand partnerships stay.
- **Menu:** every entry stays. Inbox, Autopilot and Earnings remain marked "Soon", as the user decided while the step was built.
- **Other portals:** Professional keeps its own page names. Texts there that named a Partner page now name the Professional one, such as "Client leads" in the browser tab. Brand workspaces keep "Automation preferences" and "Pilot entitlements", which they can open from their settings.
- **Unchanged on purpose:** the server message about deleting a lead with onboarding history still says "Onboarding requests", because this step changes no server code.

### Checks

CHECKS
