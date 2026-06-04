# BUG-01: Stale scan session persists when navigating to a new page

## Problem
When user scans Page A, then navigates to Page B and opens the popup, the popup still shows Page A's results (term count, domain, term list). The scan button may show "Scanning..." from Page A's scroll scanner.

## Expected behavior
Navigating to a new page should reset the scan state. The popup should show a fresh "Scan This Page" button with no results from the previous page.

## Root cause
ScanSession is stored in chrome.storage.local and never cleared on navigation. The popup reads whatever state is in storage, regardless of which page it came from.

## Fix approach
- Compare `session.pageUrl` to the current tab URL when popup opens
- If they don't match, show fresh state (ignore stale session)
- Clear scroll scanner when tab URL changes
- Consider clearing session in the `chrome.tabs.onUpdated` listener when URL changes

## Priority
High — this is the most visible UX bug. Users will hit it constantly.
