# Capture a card rate from a calculator you use normally

This optional Chrome extension observes successful requests made by the two
official calculators. It does not fetch a rate, automate the calculator, sign
in, solve a challenge, change an expense, or run a daily refresh. Use the website
normally in your own browser; the helper adds a small confirmation/export panel.

1. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**,
   and select this `website/card-rate-capture` directory.
2. Open or reload the [Mastercard calculator](https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html)
   or [Visa Singapore calculator](https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html).
3. Calculate your foreign currency into **SGD**, using **bank fee 0%**. A zero
   provider fee lets the expense app apply its chosen fee once. Any positive
   calculator amount is accepted because the observed response supplies a
   per-unit rate; the helper never treats the converted total as a unit rate.
4. Choose whether the observed rate means **SGD per 1 foreign unit** or **foreign
   units per 1 SGD**, as shown by the calculator. Nothing is preselected. The
   second choice explicitly computes the reciprocal with integer rounding.
   Check the panel's normalized **1 foreign unit = SGD** value against the
   calculator. Enter/check its actual source date, then tick the confirmation.
   If the direction or source date cannot be established, do not export.
5. Click **Export confirmed quote JSON**. This downloads one small file. It does
   not import the quote into the app or a shared service. Disable or remove the
   extension when finished.
6. In the trip app, add/edit a foreign expense, select the same Mastercard/Visa
   network, currency and date, then use **Card rates & sources → Import captured
   rate**. The matching quote is cached. It also finalizes saved estimates that
   explicitly await that network/currency/date, with an audit trail and SGD change;
   actual repayments and manual/final rates remain fixed. One capture covers all
   matching estimates. The app lists only needed dates and waits on future dates.

The export has exactly these fields (values below explain the format; they are
not a live quote):

```text
provider: "mastercard" or "visa"
from: original foreign ISO currency
to: "SGD"
date: confirmed source date, YYYY-MM-DD
rate1e8: positive integer, SGD per foreign unit multiplied by 100,000,000
sourceUrl: canonical official calculator URL above
quotedAt: time the response was observed, ISO UTC with milliseconds
```

Mastercard's response may supply `data.fxDate` and explicit currency fields. The
panel still requires confirmation. Visa's consumer request uses `fromCurr` for
the billing currency and `toCurr` for the transaction currency in the public
implementation examined; those names alone do **not** prove the direction of
`originalValues.fxRateVisa` (or the older root `fxRateWithAdditionalFee` shape,
accepted only with a zero-fee request). Visa candidates therefore require the user
to check the displayed unit rate and source date. The helper never inverts a
rate automatically or invents a source date from today's/requested date.

The MAIN-world observer wraps existing `fetch`/XHR calls only on these calculator
pages. It accepts GET requests to the known same-host calculator rate paths,
requires a zero fee, ignores error/redirect responses, bounds streamed/text
bodies to 64 KiB, and reads only specific rate fields for JSON XHR. It sends a
small, validated candidate to the isolated panel. Request headers, response
headers, cookies, tokens, arbitrary response fields and full bodies are neither
exported nor sent to the panel. There is no background service, webRequest,
storage permission, external proxy, or helper server. The official page can
observe/forge its own page messages; confirmation against the visible calculator
is essential and the extension is not a cryptographic attestation.

If the panel remains waiting, the site may have changed its endpoint/response,
used a different hostname, or not made a matching request. It intentionally
captures nothing in that situation. Do not change hosts, spoof headers, replay
credentials or bypass access controls to make capture work.

Parser evidence was read from public source code, not from a verified capture
in a real browser:

- [Mastercard request and response fields](https://raw.githubusercontent.com/wpgger/MasterCardCurrencyRate/HEAD/scrape_rate.py)
- [Older Mastercard matrix request form](https://raw.githubusercontent.com/aluuu/ex_mastercard/HEAD/lib/ex_mastercard.ex)
- [Visa consumer request and `fxRateVisa` parsing](https://raw.githubusercontent.com/avishj/ForexRadar/HEAD/src/scripts/visa-client.js)
- [Older Visa `fxRateWithAdditionalFee` parsing](https://github.com/chouex/exchange-rate-tracer/blob/main/currency.py)

Those repositories are third-party evidence, not a supported Mastercard/Visa API
contract. Their request automation/proxy behavior is not included here. No real
browser capture or live quote has been verified by this implementation's tests.

Run the bounded parser/observer checks with:

```sh
node website/card-rate-capture/test.cjs
```
