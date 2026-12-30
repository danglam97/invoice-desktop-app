import { buildInvoiceTemplate } from "./invoice-template.js";

window.electronAPI.onPrintPayload(async ({ invoice, settings }) => {
  const captureMode = new URLSearchParams(window.location.search).get("mode") === "capture";
  document.body.classList.toggle("invoice-capture-page", captureMode);
  document.querySelector("#print").innerHTML = buildInvoiceTemplate(
    invoice,
    settings,
  );
  const images = document.querySelectorAll("#print img");
  await Promise.all([
    document.fonts.ready,
    ...Array.from(images, (image) => image.decode().catch(() => {})),
  ]);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const target = captureMode
    ? document.querySelector(".invoice-document")
    : document.querySelector("#print");
  const bounds = target.getBoundingClientRect();
  window.electronAPI.invoiceRenderReady({
    x: Math.floor(bounds.x),
    y: Math.floor(bounds.y),
    width: Math.ceil(bounds.width),
    height: Math.ceil(bounds.height),
  });
});
