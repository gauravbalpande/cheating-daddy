import React, { useCallback, useEffect, useMemo, useState } from 'react';

const electron = window.require ? window.require('electron') : null;
const ipcRenderer = electron ? electron.ipcRenderer : null;

const profiles = [
    { value: 'interview', label: 'Interview' },
    { value: 'sales', label: 'Sales Call' },
    { value: 'business', label: 'Business Meeting' },
    { value: 'presentation', label: 'Presentation' },
    { value: 'negotiation', label: 'Negotiation' },
];

const languages = [
    { value: 'en-US', label: 'English (US)' },
    { value: 'en-GB', label: 'English (UK)' },
    { value: 'hi-IN', label: 'Hindi' },
    { value: 'es-ES', label: 'Spanish' },
];

function App() {
    const cheatingDaddy = window.cheatingDaddy;
    const [status, setStatus] = useState('Ready');
    const [responses, setResponses] = useState([]);
    const [currentView, setCurrentView] = useState('main');
    const [layoutMode, setLayoutMode] = useState('normal');
    const [apiKey, setApiKey] = useState('');
    const [profile, setProfile] = useState('interview');
    const [language, setLanguage] = useState('en-US');
    const [imageQuality, setImageQuality] = useState('medium');
    const [screenshotInterval, setScreenshotInterval] = useState('5');
    const [inputMessage, setInputMessage] = useState('');
    const [sessionActive, setSessionActive] = useState(false);
    const [isClickThrough, setIsClickThrough] = useState(false);
    const [initializing, setInitializing] = useState(false);

    const storage = useMemo(() => cheatingDaddy?.storage || null, [cheatingDaddy]);

    useEffect(() => {
        let mounted = true;
        async function loadPreferences() {
            if (!storage) return;
            try {
                const [config, prefs] = await Promise.all([storage.getConfig(), storage.getPreferences()]);
                if (!mounted) return;
                if (config?.layout) setLayoutMode(config.layout);
                if (prefs?.selectedProfile) setProfile(prefs.selectedProfile);
                if (prefs?.selectedLanguage) setLanguage(prefs.selectedLanguage);
                if (prefs?.selectedImageQuality) setImageQuality(prefs.selectedImageQuality);
                if (prefs?.selectedScreenshotInterval) setScreenshotInterval(prefs.selectedScreenshotInterval);
                if (prefs?.apiKey) setApiKey(prefs.apiKey);
                if (prefs?.backgroundTransparency) {
                    document.documentElement.style.setProperty('--bg-alpha', prefs.backgroundTransparency);
                }
                const savedKey = await storage.getApiKey();
                if (savedKey) setApiKey(savedKey);
            } catch (error) {
                console.error('Failed to load preferences', error);
            }
        }
        loadPreferences();
        return () => {
            mounted = false;
        };
    }, [storage]);

    const handleStart = useCallback(async () => {
        if (!cheatingDaddy) return;
        if (!apiKey.trim()) {
            setStatus('Add your Gemini API key to start');
            return;
        }
        setInitializing(true);
        try {
            if (storage) {
                await storage.setApiKey(apiKey.trim());
                await storage.updatePreference('selectedProfile', profile);
                await storage.updatePreference('selectedLanguage', language);
                await storage.updatePreference('selectedImageQuality', imageQuality);
                await storage.updatePreference('selectedScreenshotInterval', screenshotInterval);
            }
            await cheatingDaddy.initializeGemini(profile, language);
            await cheatingDaddy.startCapture(screenshotInterval, imageQuality);
            setResponses([]);
            setCurrentView('assistant');
            setSessionActive(true);
            setStatus('Listening...');
        } catch (error) {
            console.error('Unable to start session', error);
            setStatus(`Error: ${error.message}`);
        } finally {
            setInitializing(false);
        }
    }, [apiKey, cheatingDaddy, imageQuality, language, profile, screenshotInterval, storage]);

    const handleStop = useCallback(async () => {
        try {
            await cheatingDaddy?.stopCapture();
            if (ipcRenderer) {
                await ipcRenderer.invoke('close-session');
            }
        } catch (error) {
            console.error('Unable to stop session', error);
        } finally {
            setSessionActive(false);
            setCurrentView('main');
            setStatus('Ready');
        }
    }, [cheatingDaddy]);

    useEffect(() => {
        const uiHooks = {
            getCurrentView: () => currentView,
            getLayoutMode: () => layoutMode,
            setStatus,
            addNewResponse: response => setResponses(prev => [...prev, response]),
            updateCurrentResponse: response =>
                setResponses(prev => {
                    if (prev.length === 0) return [response];
                    return [...prev.slice(0, -1), response];
                }),
            handleStart,
            getElement: () => null,
        };
        window.cheatingDaddyAttachUI?.(uiHooks);
    }, [currentView, handleStart, layoutMode]);

    useEffect(() => {
        if (!ipcRenderer) return undefined;
        const handleClickThrough = (_, enabled) => setIsClickThrough(enabled);
        const handleReconnectFailed = (_, data) =>
            setResponses(prev => [...prev, data?.message || 'Reconnection failed']);

        ipcRenderer.on('click-through-toggled', handleClickThrough);
        ipcRenderer.on('reconnect-failed', handleReconnectFailed);
        return () => {
            ipcRenderer.removeListener('click-through-toggled', handleClickThrough);
            ipcRenderer.removeListener('reconnect-failed', handleReconnectFailed);
        };
    }, []);

    const handleSendText = useCallback(async () => {
        const message = inputMessage.trim();
        if (!message) return;
        try {
            await cheatingDaddy?.sendTextMessage(message);
            setInputMessage('');
            setStatus('Message sent');
        } catch (error) {
            console.error('Unable to send text message', error);
            setStatus(`Error: ${error.message}`);
        }
    }, [cheatingDaddy, inputMessage]);

    const handleManualScreenshot = useCallback(async () => {
        if (typeof window.captureManualScreenshot === 'function') {
            await window.captureManualScreenshot(imageQuality);
        }
    }, [imageQuality]);

    const toggleVisibility = useCallback(async () => {
        if (!ipcRenderer) return;
        await ipcRenderer.invoke('toggle-window-visibility');
    }, []);

    const handleLayoutChange = useCallback(
        async nextLayout => {
            setLayoutMode(nextLayout);
            if (storage) {
                await storage.updateConfig('layout', nextLayout);
            }
            if (ipcRenderer) {
                await ipcRenderer.invoke('update-sizes');
            }
        },
        [storage]
    );

    return (
        <div className="shell">
            <div className="header">
                <div>
                    <div className="title">Cheating Daddy</div>
                    <div className="status">{status}</div>
                </div>
                <div className="controls">
                    <button className="btn ghost" onClick={toggleVisibility}>
                        {isClickThrough ? 'Show Window' : 'Hide Window'}
                    </button>
                    <button className="btn" onClick={() => handleLayoutChange(layoutMode === 'normal' ? 'compact' : 'normal')}>
                        {layoutMode === 'normal' ? 'Compact' : 'Normal'}
                    </button>
                </div>
            </div>

            <div className="content">
                <div className="panel">
                    <h3>Session</h3>
                    <div className="field">
                        <label>Gemini API Key</label>
                        <input
                            type="password"
                            value={apiKey}
                            onChange={e => setApiKey(e.target.value)}
                            placeholder="Paste your API key"
                        />
                    </div>
                    <div className="field">
                        <label>Profile</label>
                        <select value={profile} onChange={e => setProfile(e.target.value)}>
                            {profiles.map(option => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="field">
                        <label>Language</label>
                        <select value={language} onChange={e => setLanguage(e.target.value)}>
                            {languages.map(option => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="field">
                        <label>Screenshot interval (seconds)</label>
                        <select value={screenshotInterval} onChange={e => setScreenshotInterval(e.target.value)}>
                            <option value="manual">Manual only</option>
                            <option value="5">5</option>
                            <option value="10">10</option>
                            <option value="20">20</option>
                        </select>
                    </div>
                    <div className="field">
                        <label>Image quality</label>
                        <select value={imageQuality} onChange={e => setImageQuality(e.target.value)}>
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                        </select>
                    </div>
                    <div className="controls">
                        <button className="btn primary" disabled={initializing} onClick={handleStart}>
                            {initializing ? 'Starting…' : sessionActive ? 'Restart Session' : 'Start Session'}
                        </button>
                        <button className="btn" onClick={handleStop} disabled={!sessionActive}>
                            Stop
                        </button>
                    </div>
                    <div className="helper">Cmd/Ctrl + Enter will start or take a screenshot.</div>
                </div>

                <div className="panel" style={{ display: 'flex', flexDirection: 'column' }}>
                    <h3>Live responses</h3>
                    <div className="responses">
                        {responses.length === 0 && <div className="helper">Responses will appear here.</div>}
                        {responses.map((response, index) => (
                            <div key={index} className="response">
                                {response}
                            </div>
                        ))}
                    </div>
                    <div className="field" style={{ marginTop: 10 }}>
                        <label>Send a message</label>
                        <textarea
                            value={inputMessage}
                            onChange={e => setInputMessage(e.target.value)}
                            placeholder="Type a message to send to the AI"
                        />
                    </div>
                    <div className="controls">
                        <button className="btn" onClick={handleSendText} disabled={!inputMessage.trim()}>
                            Send Text
                        </button>
                        <button className="btn" onClick={handleManualScreenshot} disabled={!sessionActive}>
                            Capture Screenshot
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default App;


