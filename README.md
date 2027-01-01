# Retirement Income Gap Calculator

Standalone static calculator for Heather’s Wix site. Visitors open it as a full page, enter their own numbers, see an illustrated retirement income gap, and can book a call. The page can still sit in an iframe if needed.

The calculator math runs in the browser. This site does not store the entries. If a visitor submits the report form, the name, contact details, and the numbers and results on the page are sent through FormSubmit to The Fiduciary Firm. If the visitor books a call, the name and email may be filled in on the Calendly scheduling page.

## Configure Heather’s details

Edit **`js/config.js`**. That one file holds:

- Agent name, title, and brand name
- Home page URL for the header HOME link
- Booking URL
- Phone number
- Logo URL
- Lead capture endpoint
- Brand colors
- Starting values
- Illustrative annuity payout rates by age
- Medicare IRMAA year, brackets, and surcharge amounts, including the married-filing-separately schedule
- IRS Uniform Lifetime Table factors used for required distributions
- Sample strategy assumptions, including conversion tax rate, the share of pre-tax savings illustrated as whole life funding, the whole life crediting rate, and the year-by-year paid-up additions premium reduction schedule
- Privacy policy URL, left empty until a policy page is available

When CMS publishes a new Medicare premium year, update the `irmaa` block in `js/config.js`.

Book a call buttons open `bookingUrl` in a new tab. The call button stays hidden while `phone` and `phoneTel` are empty.

Lead capture uses FormSubmit. `leadCapture.endpointUrl` is currently `https://formsubmit.co/ajax/thefiduciaryfirm@gmail.com`. The page sends a form-encoded POST with `Accept: application/json`. After FormSubmit’s activation email is confirmed, replace the email address in that URL with the random alias FormSubmit provides, so the address is hidden from the page source. If `endpointUrl` is empty, the report download still works and the lead is not sent. If FormSubmit asks for first-time activation, open `activate-formsubmit.html` on this site and submit that form once, then confirm the email FormSubmit sends to thefiduciaryfirm@gmail.com.

## Run locally

```bash
npm test
npm start
```

Then open `http://localhost:4173`.

## Live site

After GitHub Pages is enabled for this repository, the calculator is served at:

https://thefiduciaryfirm.github.io/retirement-income-gap-calculator/

The stylesheet and script links in `index.html` include a `?v=` value. Change that value on every release so browsers load the new CSS and JavaScript instead of a cached copy.

In the repository, open **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, **Branch** to `main`, and the folder to `/ (root)`, then save.

## Add it to Wix

Heather can link to the public calculator URL from the Wix site and let visitors open it as a full page. The header HOME link returns to `homeUrl` in `js/config.js`.

The calculator can also sit in an iframe. Use the public `https` URL above.

### Option A: Embed a site

1. Publish this site and copy its public URL.
2. In the Wix Editor, click **Add Elements** (+).
3. Choose **Embed Code** → **Embed a Site**.
4. Paste the calculator URL.
5. Stretch the element to the full content width.
6. Set the height generously (about 2400–3200 px on desktop, and check mobile). Wix’s “Embed a Site” frame does not listen for automatic height messages, so a tall frame avoids an inner scrollbar.
7. Preview on desktop and mobile, then publish the Wix site.

### Option B: Embed HTML, with automatic height

Use this when you want the iframe to grow and shrink with the calculator.

1. In the Wix Editor, click **Add Elements** (+).
2. Choose **Embed Code** → **Embed HTML**.
3. Choose **Code** and paste the snippet below.
4. Stretch the element to the full content width. Set a starting height of about 900 px; the script will resize it.
5. Update the preview, then publish.

```html
<iframe
  id="retirement-gap-calculator"
  src="https://thefiduciaryfirm.github.io/retirement-income-gap-calculator/"
  title="Retirement Income Gap Calculator"
  style="width:100%;border:0;min-height:900px;display:block;"
  loading="lazy"
></iframe>
<script>
  window.addEventListener("message", function (event) {
    var data = event.data || {};
    if (data.type !== "retirement-calculator-resize") return;
    var frame = document.getElementById("retirement-gap-calculator");
    if (!frame || !data.height) return;
    frame.style.height = Math.ceil(data.height) + "px";
  });
</script>
```

The calculator posts `{ type: "retirement-calculator-resize", height: <pixels> }` to the parent page whenever its layout changes.

Wix may sandbox HTML embeds. If the automatic resize script does not run, use Option A and give the frame a fixed, generous height.

## Illustration method

See the “How this illustration works” section on the page. In short: annual accumulation by account type, required distributions, inflation-adjusted withdrawals, and estimated Medicare IRMAA from MAGI two years earlier.

The payout rates in `js/config.js` are sample figures for education. They are not quotes.

Whole life cash value is a simplified paid-up additions illustration. The default sample crediting rate is 4.25%, which is not guaranteed. The premium reduction schedule is 30% in policy year 1, 15% in year 2, 10% in years 3-5, and 5% from year 6 onward. Those reductions are fitted estimates from published PUA-heavy illustrations (Insurance and Estate Strategies, Apr 2024; The Insurance Pro Blog), not actual carrier charges.
