const fs = require('fs');
let html = fs.readFileSync('d:/ipd/elastic-layout/examples/simple-demo/index.html', 'utf8');

let idx = 0;
html = html.replace(/class="feature-card"/g, () => `id="feat-${++idx}" class="feature-card" data-elastic-node="true" data-elastic-min="220" data-elastic-ideal-w="269" data-elastic-ideal-h="300"`);

idx = 0;
html = html.replace(/class="menu-card"/g, () => `id="menu-${++idx}" class="menu-card" data-elastic-node="true" data-elastic-min="240" data-elastic-ideal-w="269" data-elastic-ideal-h="420"`);

idx = 0;
html = html.replace(/class="testimonial-card"/g, () => `id="testi-${++idx}" class="testimonial-card" data-elastic-node="true" data-elastic-min="300" data-elastic-ideal-w="364" data-elastic-ideal-h="240"`);

idx = 0;
html = html.replace(/class="gallery-item"/g, () => `id="gal-${++idx}" class="gallery-item" data-elastic-node="true" data-elastic-min="280" data-elastic-ideal-w="361" data-elastic-ideal-h="361"`);

fs.writeFileSync('d:/ipd/elastic-layout/examples/simple-demo/index.html', html);
console.log('HTML updated.');
