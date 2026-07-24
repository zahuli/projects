/* ===========================================================================
   cars.js — real top-down car sprites for Rally Combat
   Sprites: "Free Top Down Car Sprites" by Unlucky Studio (unluckystudio.com),
   released CC0 (public domain) via OpenGameArt. Trimmed to the visible car.
   Cars face NOSE-UP (forward = -y) which matches the game's rotation.
   =========================================================================== */

// world length (px) chosen per car; width derived from the sprite's aspect ratio
// aspect = spriteWidth / spriteHeight (measured from the trimmed PNGs)
const CAR_MODELS = {
  audi:   { file: 'assets/cars/Audi.png',        len: 54, aspect: 0.458 },
  viper:  { file: 'assets/cars/Black_viper.png', len: 56, aspect: 0.486 },
  muscle: { file: 'assets/cars/Car.png',         len: 58, aspect: 0.422 },
  taxi:   { file: 'assets/cars/taxi.png',        len: 54, aspect: 0.538 },
  police: { file: 'assets/cars/Police.png',      len: 55, aspect: 0.458 },
  truck:  { file: 'assets/cars/Mini_truck.png',  len: 62, aspect: 0.444 }
};

// fill in world w/h for each model
for (const k in CAR_MODELS) {
  const m = CAR_MODELS[k];
  m.h = m.len;
  m.w = Math.round(m.len * m.aspect);
}

// --- sprite cache (keyed by model) ---
const _spriteCache = {};
function getCarSprite(type) {
  if (_spriteCache[type]) return _spriteCache[type];
  const img = new Image();
  img.src = CAR_MODELS[type].file;
  _spriteCache[type] = img;
  return img;
}

// preload all car images up front
for (const k in CAR_MODELS) getCarSprite(k);
