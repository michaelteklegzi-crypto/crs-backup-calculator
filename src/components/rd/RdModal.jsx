import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// Pop-up for the customer screens. Centred on larger screens, a bottom sheet on
// phones. Closes with ✕, Escape or a tap outside; keeps focus inside while open
// and returns it to the button that opened it.
const RdModal = ({ open, onClose, labelledBy, wide = false, children }) => {
    const panel = useRef(null);
    const opener = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        opener.current = document.activeElement;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const focusables = () => [...panel.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled);
        const first = panel.current.querySelector('[data-autofocus]') || focusables()[0];
        first?.focus({ preventScroll: true });
        const onKey = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); onClose(); }
            if (e.key === 'Tab') {
                const f = focusables(); if (!f.length) return;
                if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
                else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
            }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = prevOverflow;
            opener.current?.focus?.({ preventScroll: true });
        };
    }, [open, onClose]);

    if (!open) return null;
    return createPortal(
        <div className="rd rd-modal-root" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={panel} className={`rd-modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
                <button className="rd-modal-close" onClick={onClose} aria-label="Close">
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
                {children}
            </div>
        </div>,
        document.body
    );
};

export default RdModal;
