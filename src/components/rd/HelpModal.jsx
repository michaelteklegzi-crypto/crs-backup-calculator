import React, { useState } from 'react';
import RdModal from './RdModal';

// Help: the two walkthrough videos, then the steps in short.
// Videos live in public/videos (H.264 + AAC, fast start, so they play on phones).
const VIDEOS = [
    {
        id: 'customer',
        title: 'Part 1: How the calculator works',
        who: 'For customers and field officers',
        length: '5.5 min',
        desc: 'From the start page to the PDF proposal: how the system works through a day, appliances, outages and place, the recommended system, the price and the savings.',
        src: '/videos/part1-how-the-calculator-works.mp4',
        poster: '/videos/part1-cover.jpg'
    },
    {
        id: 'admin',
        title: 'Part 2: Setting up the admin portal',
        who: 'For CRS staff',
        length: '4 min',
        desc: 'Signing in, settings and prices, the cost engine and exchange rate, the appliance list, banks, leads, field audits, and giving field officers access.',
        src: '/videos/part2-admin-portal-setup.mp4',
        poster: '/videos/part2-cover.jpg'
    }
];

const HelpModal = ({ open, onClose }) => {
    const [playing, setPlaying] = useState(VIDEOS[0].id);
    const video = VIDEOS.find(v => v.id === playing);

    return (
        <RdModal open={open} onClose={onClose} labelledBy="rd-help-title" wide>
            <h2 id="rd-help-title" className="wide" style={{ fontSize: 30, fontWeight: 760, marginBottom: 6, paddingRight: 48 }}>Help</h2>
            <p className="muted" style={{ marginBottom: 20 }}>Two short videos show the whole app: one for customers, one for CRS staff.</p>

            <div className="rd-help">
                <div>
                    <video key={video.id} className="rd-help-video" controls playsInline preload="metadata" poster={video.poster}>
                        <source src={video.src} type="video/mp4" />
                        Your browser can&rsquo;t play this video. <a href={video.src}>Download it</a> instead.
                    </video>
                    <h3 className="wide" style={{ fontSize: 19, fontWeight: 720, marginTop: 14 }}>{video.title}</h3>
                    <p className="muted small" style={{ marginTop: 4 }}>{video.who}, {video.length}. {video.desc}</p>
                </div>
                <div role="radiogroup" aria-label="Choose a video" className="rd-help-list">
                    {VIDEOS.map(v => (
                        <button key={v.id} role="radio" aria-checked={v.id === playing} className="rd-option rd-help-pick" onClick={() => setPlaying(v.id)}>
                            <img src={v.poster} alt="" />
                            <span style={{ margin: 0, color: 'inherit' }}>
                                <strong>{v.title}</strong>
                                <span>{v.who}, {v.length}</span>
                            </span>
                        </button>
                    ))}
                    <div className="rd-help-steps">
                        <h3 style={{ fontSize: 16, marginBottom: 8 }}>The steps in short</h3>
                        <ol>
                            <li><strong>Start:</strong> choose a home or a business and its type. Typical appliances are filled in.</li>
                            <li><strong>Appliances:</strong> change numbers, add what is missing, and switch off what can wait during an outage.</li>
                            <li><strong>Outages and place:</strong> how long outages last, where the building is, and solar or battery only.</li>
                            <li><strong>Your system:</strong> the battery, inverter and solar, the price, and the saving against diesel. Download the PDF, pay monthly, or book a site visit.</li>
                        </ol>
                    </div>
                </div>
            </div>
        </RdModal>
    );
};

export default HelpModal;
