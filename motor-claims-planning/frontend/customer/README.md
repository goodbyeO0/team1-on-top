# 2. Give the customer one editable report

**Screens:** / (chat with visible Report incident, Policies and My claims links), /policies, /report/[draftId], /claims and /claims/[claimId]. Make a blank draft when the user selects Report incident. Manual entry and chat prefill share this form and validation.

1. Use the session to show reporter “Demo Father.” Ask who drove, car/policy, collision or windscreen, when, where, short description and whether the car can be driven. If another person drove, collect their name and permission (yes/no/unknown). For holder driving, prefill the holder name and allow correction. Support a local date/time input converted to an offset-bearing timestamp.
2. Allow optional synthetic car photos. Upload one at a time, JPEG or PNG, up to 5 MiB each. Show a thumbnail and retain saved fields if an upload fails. Uploads never go to the model.
3. Show a coverage hint with the rule explanation. Display missing fields beside their inputs. Require a known owned policy, all incident/driver fields above and a nonfuture incident time before submission. Whitespace is empty.
4. Review panel displays reporter, actual driver, incident, car, evidence and hint. Editing refreshes the panel. The customer confirms and clicks Submit. The server uses the latest draft version. A double click or network retry yields one claim and one submitted event.
5. Open the tracker with claim reference, current status, latest action and a chronological history. Show the officer's exact question, a reply box, confirmation after sending, garage estimate when present and the officer's final reason. Refresh the detail on navigation or a Refresh action for the live demo.

**Acceptance:** C1 can file without a photo, correct a mistaken driver before submission and reload the tracker after a reply. Another customer cannot read the draft, photos or claim by changing the URL.
