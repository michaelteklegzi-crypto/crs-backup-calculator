import React from 'react';
import RdModal from './RdModal';

// Help: the steps in short. (Walkthrough videos are shared with partners directly,
// not hosted in the app.)
const STEPS = [
    ['Start', 'Choose a home or a business and its type. Typical appliances are filled in.'],
    ['Appliances', 'Change the numbers, add what is missing, and switch off what can wait during an outage.'],
    ['Outages and place', 'How long outages last, where the building is, and solar or battery only. Outside Ethiopia, add your average monthly electricity bill.'],
    ['Your system', 'The battery, inverter and solar, the price, your yearly electricity bill saving, and the saving against diesel. Download the PDF, pay monthly, or book a site visit.']
];

const HelpModal = ({ open, onClose }) => (
    <RdModal open={open} onClose={onClose} labelledBy="rd-help-title">
        <h2 id="rd-help-title" className="wide" style={{ fontSize: 28, fontWeight: 760, marginBottom: 6, paddingRight: 48 }}>Help</h2>
        <p className="muted" style={{ marginBottom: 18 }}>Four steps, about two minutes. You can go back and change any answer.</p>
        <ol className="rd-help-steps-list">
            {STEPS.map(([title, text], i) => (
                <li key={title}>
                    <span className="n" aria-hidden="true">{i + 1}</span>
                    <div><strong>{title}</strong><p className="muted small">{text}</p></div>
                </li>
            ))}
        </ol>
        <p className="muted small" style={{ marginTop: 18 }}>Questions? Book a site visit from your results and a CRS engineer will contact you.</p>
    </RdModal>
);

export default HelpModal;
