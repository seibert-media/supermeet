// christmas theme: snow falling from the top, piling up on the event titles

SNOW_FLAKES = 100;
SNOW_BUCKET = 4; // px of title width per pile height bucket
SNOW_MAX_PILE = 18; // px
SNOW_SLOPE = 2; // px height difference between buckets before snow slides off
SNOW_CAP_OFFSET = 0.27; // Lato's cap height starts this far (in em) below the line box top

snow_canvas = null;
snow_ctx = null;
snow_flakes = [];
snow_piles = {};


function snow_season() {
    const now = new Date();
    return now.getMonth() == 11 && now.getDate() <= 26;
}


function snow_new_flake(anywhere) {
    const r = 1.5 + Math.random() * 2.5;
    return {
        x: Math.random() * snow_canvas.width,
        y: anywhere ? Math.random() * snow_canvas.height : -r,
        r: r,
        speed: 0.4 + r * 0.3,
        phase: Math.random() * Math.PI * 2,
    };
}


// the text lines of all event titles, each with the pile of snow resting on it
function snow_surfaces() {
    const piles = {};
    const surfaces = [];
    const titles = document.querySelectorAll('#supermeet h2');

    for (let t = 0; t < titles.length; t++) {
        const walker = document.createTreeWalker(titles[t], NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const font_size = parseFloat(window.getComputedStyle(node.parentNode).fontSize);
            const range = document.createRange();
            range.selectNodeContents(node);
            const rects = range.getClientRects();

            for (let i = 0; i < rects.length; i++) {
                const rect = rects[i];
                if (rect.width < SNOW_BUCKET) {
                    continue;
                }

                const top = rect.top + font_size * SNOW_CAP_OFFSET;
                // titles get re-rendered every second, so keep the pile as long
                // as the same text is in the same place
                const key = [
                    Math.round(rect.left + window.scrollX),
                    Math.round(top + window.scrollY),
                    Math.round(rect.width),
                    node.textContent,
                ].join('|');

                let heights = snow_piles[key];
                if (!heights) {
                    heights = new Float32Array(Math.ceil(rect.width / SNOW_BUCKET));
                }
                piles[key] = heights;
                surfaces.push({left: rect.left, top: top, width: rect.width, heights: heights});
            }
        }
    }

    // forget piles of titles which are gone
    snow_piles = piles;
    surfaces.sort((a, b) => a.top - b.top);
    return surfaces;
}


// let snow slide sideways until no step is steeper than SNOW_SLOPE,
// snow sliding off either end of the title is lost
function snow_settle(heights, i) {
    while (true) {
        const left = i > 0 ? heights[i - 1] : 0;
        const right = i < heights.length - 1 ? heights[i + 1] : 0;
        const lower = Math.min(left, right);
        const excess = heights[i] - lower - SNOW_SLOPE;

        if (excess <= 0.01) {
            return;
        }

        const target = left <= right ? i - 1 : i + 1;
        heights[i] -= excess / 2;
        if (target < 0 || target >= heights.length) {
            return;
        }
        heights[target] += excess / 2;
        i = target;
    }
}


function snow_update(surfaces) {
    const width = snow_canvas.width;
    const height = snow_canvas.height;

    for (let n = 0; n < snow_flakes.length; n++) {
        const flake = snow_flakes[n];
        const prev_bottom = flake.y + flake.r;

        flake.phase += 0.02;
        flake.x += Math.sin(flake.phase) * 0.4;
        flake.y += flake.speed;

        if (flake.x < 0) {
            flake.x += width;
        } else if (flake.x >= width) {
            flake.x -= width;
        }

        for (const surface of surfaces) {
            if (flake.x < surface.left || flake.x >= surface.left + surface.width) {
                continue;
            }

            const bucket = Math.floor((flake.x - surface.left) / SNOW_BUCKET);
            const pile = surface.heights[bucket];
            const level = surface.top - pile;

            if (pile < SNOW_MAX_PILE && prev_bottom <= level && flake.y + flake.r > level) {
                surface.heights[bucket] = Math.min(SNOW_MAX_PILE, pile + flake.r * 0.5);
                snow_settle(surface.heights, bucket);
                snow_flakes[n] = snow_new_flake(false);
                break;
            }
        }

        if (flake.y - flake.r > height) {
            snow_flakes[n] = snow_new_flake(false);
        }
    }
}


function snow_draw(surfaces) {
    snow_ctx.clearRect(0, 0, snow_canvas.width, snow_canvas.height);
    snow_ctx.fillStyle = '#FFFFFF';

    for (const surface of surfaces) {
        snow_ctx.beginPath();
        snow_ctx.moveTo(surface.left, surface.top);
        for (let b = 0; b < surface.heights.length; b++) {
            const x = Math.min(surface.left + b * SNOW_BUCKET + SNOW_BUCKET / 2, surface.left + surface.width);
            snow_ctx.lineTo(x, surface.top - surface.heights[b]);
        }
        snow_ctx.lineTo(surface.left + surface.width, surface.top);
        snow_ctx.closePath();
        snow_ctx.fill();
    }

    snow_ctx.beginPath();
    for (const flake of snow_flakes) {
        snow_ctx.moveTo(flake.x + flake.r, flake.y);
        snow_ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
    }
    snow_ctx.fill();
}


function snow_frame() {
    if (!snow_canvas) {
        return;
    }

    const surfaces = snow_surfaces();
    snow_update(surfaces);
    snow_draw(surfaces);
    window.requestAnimationFrame(snow_frame);
}


function snow_resize() {
    snow_canvas.width = window.innerWidth;
    snow_canvas.height = window.innerHeight;
}


function snow_start() {
    if (!snow_season()) {
        return;
    }

    snow_canvas = make_element('canvas');
    snow_canvas.id = 'snow';
    snow_ctx = snow_canvas.getContext('2d');
    document.body.append(snow_canvas);
    snow_resize();
    window.addEventListener('resize', snow_resize);

    for (let n = 0; n < SNOW_FLAKES; n++) {
        snow_flakes.push(snow_new_flake(true));
    }
    window.requestAnimationFrame(snow_frame);

    // displays run for weeks, stop the snow once christmas is over
    const season_check = window.setInterval(function() {
        if (snow_season()) {
            return;
        }
        console.info('christmas is over, stopping snow');
        window.clearInterval(season_check);
        window.removeEventListener('resize', snow_resize);
        snow_canvas.remove();
        snow_canvas = null;
    }, 3600000);
}
document.addEventListener('DOMContentLoaded', snow_start);
