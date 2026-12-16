// Mirrors the room state on the LED ring of the meeting room tablets,
// through the meetingtablet-ledbridge app which listens on 127.0.0.1 on
// the tablet itself.
//
// Opt-in via ?led=1 in the URL: on any other device there is no bridge,
// and requests to 127.0.0.1 from a public site make desktop browsers ask
// the user for permission to access the local network.
LED_ENABLED = new URLSearchParams(window.location.search).get('led') == '1';
LED_BRIDGE = 'http://127.0.0.1:8477/led?preset=';
// sent again from time to time, in case the bridge restarted meanwhile
LED_REFRESH = 5 * 60 * 1000;
LED_RETRY = 30 * 1000;

led_preset = null;
led_sent_at = 0;


function set_led(preset) {
    if (!LED_ENABLED) {
        return;
    }

    const sent_now = Date.now();
    if (preset == led_preset && sent_now - led_sent_at < LED_REFRESH) {
        return;
    }

    led_preset = preset;
    led_sent_at = sent_now;

    function retry_soon(reason) {
        console.warn('setting led to ' + preset + ' failed: ' + reason);
        if (led_preset == preset) {
            led_sent_at = sent_now - LED_REFRESH + LED_RETRY;
        }
    }

    fetch(LED_BRIDGE + encodeURIComponent(preset)).then(function(response) {
        if (!response.ok) {
            retry_soon('HTTP ' + response.status);
        }
    }).catch(retry_soon);
}
