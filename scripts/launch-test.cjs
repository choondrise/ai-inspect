// Playwright requests plaintext storage by default. Require the real Linux secret service for this test.
const { app } = require('electron');
app.commandLine.removeSwitch('password-store');
app.commandLine.appendSwitch('password-store', 'gnome-libsecret');
app.commandLine.appendSwitch('disable-background-timer-throttling');
require('../dist/desktop/main.cjs');
