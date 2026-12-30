import React from 'react';

// Faint CRS plug mark over the middle of every PDF page. The pages are turned into images
// (utils/pdfExport.js), so the mark becomes part of the page and can't be lifted out or edited away.
// It sits on top of the content at low opacity, so covering it with another logo would show.
const PdfWatermark = () => (
    <img
        src="/images/crs-watermark.png"
        alt=""
        aria-hidden="true"
        data-watermark="crs"
        style={{ position: 'absolute', left: '50%', top: '50%', width: 620, height: 620, marginLeft: -310, marginTop: -310, opacity: 0.06, zIndex: 5, pointerEvents: 'none' }}
    />
);

export default PdfWatermark;
