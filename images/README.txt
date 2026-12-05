SHOP POS — PHOTOS FOR THE COURSEWORK REPORT
===========================================

The report at ../report.html has eight photo placeholders (Figures 1–8).
Each placeholder shows the file name it expects. Save your screenshots in
this folder with these exact names:

    01-dashboard.png   Figure 1  Signed-in dashboard with a little sales data
    02-pos.png         Figure 2  Point of Sale with items in the cart and a discount
    03-checkout.png    Figure 3  Checkout dialog with cash received and change
    04-receipt.png     Figure 4  Receipt shown after completing a sale
    05-print.png       Figure 5  The printed receipt (or the print preview)
    06-reports.png     Figure 6  Reports page for a date range
    07-settings.png    Figure 7  Settings page, including backup controls
    08-mobile.png      Figure 8  The same app on a phone (narrow window is fine)

HOW TO TAKE GOOD SCREENSHOTS
----------------------------
1. Add a few products and record at least two sales first, so the dashboard
   and reports are not empty. Empty screens make weak evidence.
2. Use a window about 1440 x 900 for desktop shots. On macOS press
   Cmd + Shift + 4 then Space and click the window to capture it cleanly.
3. For the phone shot, narrow the browser window to roughly 390 px wide,
   or use the browser's device toolbar, then capture the full window.
4. For the printed receipt, use the Print receipt button and capture the
   print preview, or print to PDF and screenshot the PDF page.
5. Keep the browser's own toolbar out of the shot where possible, and do not
   include personal bookmarks, tabs or other windows.
6. Crop consistently. A plain border around each image is added by the
   report, so do not add your own frame.

HOW TO INSERT A PHOTO
---------------------
In report.html, each figure contains a placeholder block like this:

    <div class="shot">
        <span class="tag">Photo 2</span>
        <span class="what">Point of Sale: product grid, cart and discount</span>
        <span class="file">save as <code>images/02-pos.png</code></span>
    </div>

Replace that whole <div class="shot"> ... </div> block with a single image:

    <img src="images/02-pos.png" alt="Point of Sale screen with three items in the cart">

Keep the <figure> and <figcaption> around it. The stylesheet already sizes
images to the page width and keeps captions with them.

IMPORTANT
---------
- Use screenshots of the real application. Do not mock up images.
- Do not show real customer names, card numbers or personal data. The
  system does not collect them, so this should be automatic.
- If you rename a file, update the src in report.html to match.
- Keep images reasonably small (under about 500 KB each) so the report
  still opens quickly and prints without delay.
