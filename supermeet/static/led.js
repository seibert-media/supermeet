// Mirrors the room state on the LED ring of the meeting room tablets,
// through the meetingtablet-ledbridge app which listens on 127.0.0.1 on
// the tablet itself.
//
// Only included for ?led=1, see room_view.html.
LED_BRIDGE = 'http://127.0.0.1:8477/led?preset=';
// sent again from time to time, in case the bridge restarted meanwhile
LED_REFRESH = 5 * 60 * 1000;
LED_RETRY = 30 * 1000;

led_preset = null;
led_sent_at = 0;


function set_led(preset) {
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
