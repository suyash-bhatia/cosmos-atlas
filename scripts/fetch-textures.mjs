import fs from 'node:fs';
import path from 'node:path';

const BASE_DIR = path.resolve(process.cwd(), 'public/textures');

const TEXTURES = [
  ['planets/earth_normal.jpg', 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_normal_2048.jpg'],
  ['planets/earth_specular.jpg', 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_specular_2048.jpg'],
  ['planets/2k_earth_daymap.jpg', 'https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg'],
  ['planets/2k_earth_clouds.jpg', 'https://www.solarsystemscope.com/textures/download/2k_earth_clouds.jpg'],
  ['planets/2k_earth_nightmap.jpg', 'https://www.solarsystemscope.com/textures/download/2k_earth_nightmap.jpg'],
  ['planets/2k_moon.jpg', 'https://www.solarsystemscope.com/textures/download/2k_moon.jpg'],
  ['planets/2k_mercury.jpg', 'https://www.solarsystemscope.com/textures/download/2k_mercury.jpg'],
  ['planets/2k_venus_atmosphere.jpg', 'https://www.solarsystemscope.com/textures/download/2k_venus_atmosphere.jpg'],
  ['planets/2k_mars.jpg', 'https://www.solarsystemscope.com/textures/download/2k_mars.jpg'],
  ['planets/2k_jupiter.jpg', 'https://www.solarsystemscope.com/textures/download/2k_jupiter.jpg'],
  ['planets/2k_saturn.jpg', 'https://www.solarsystemscope.com/textures/download/2k_saturn.jpg'],
  ['planets/2k_saturn_ring_alpha.png', 'https://www.solarsystemscope.com/textures/download/2k_saturn_ring_alpha.png'],
  ['planets/2k_uranus.jpg', 'https://www.solarsystemscope.com/textures/download/2k_uranus.jpg'],
  ['planets/2k_neptune.jpg', 'https://www.solarsystemscope.com/textures/download/2k_neptune.jpg'],
  ['planets/2k_ceres_fictional.jpg', 'https://www.solarsystemscope.com/textures/download/2k_ceres_fictional.jpg'],
  ['planets/2k_eris_fictional.jpg', 'https://www.solarsystemscope.com/textures/download/2k_eris_fictional.jpg'],
  ['planets/2k_sun.jpg', 'https://www.solarsystemscope.com/textures/download/2k_sun.jpg'],
  ['planets/2k_stars_milky_way.jpg', 'https://www.solarsystemscope.com/textures/download/2k_stars_milky_way.jpg'],
  // Outer moons, Pluto, and small bodies (NASA/USGS/Galileo/Cassini/New Horizons/OSIRIS-REx/Dawn/Rosetta)
  ['planets/2k_io.jpg', 'https://upload.wikimedia.org/wikipedia/commons/4/48/Io_for_GeoHacks.jpg'],
  ['planets/2k_europa.jpg', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/hires/europa.jpg'],
  ['planets/2k_ganymede.png', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Ganymede_map_by_Askaniy.png/1920px-Ganymede_map_by_Askaniy.png'],
  ['planets/2k_enceladus.jpg', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/Enceladus_Color_Map.jpg/1920px-Enceladus_Color_Map.jpg'],
  ['planets/2k_titan_clouds.jpg', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/hires/titan-clouds.jpg'],
  ['planets/2k_triton.jpg', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/hires/triton.jpg'],
  ['planets/2k_pluto.jpg', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/hires/pluto.jpg'],
  ['planets/pluto_normal.png', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/hires/pluto-normal.png'],
  ['planets/2k_phobos.jpg', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Phobos_Viking_Mosaic_DLRcontrol_7200.jpg/1920px-Phobos_Viking_Mosaic_DLRcontrol_7200.jpg'],
  ['planets/2k_vesta.jpg', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/hires/vesta.jpg'],
  ['planets/2k_bennu.jpg', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/hires/bennu.jpg'],
  ['planets/2k_comet_67p.jpg', 'https://raw.githubusercontent.com/CelestiaProject/CelestiaContent/master/textures/medres/67p.jpg'],
  // Deep sky astrophotography (Hubble/ESA/NASA/EHT)
  ['deepsky/orion_nebula.jpg', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Orion_Nebula_-_Hubble_2006_mosaic.jpg/1920px-Orion_Nebula_-_Hubble_2006_mosaic.jpg'],
  ['deepsky/crab_nebula.jpg', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Crab_Nebula.jpg/1920px-Crab_Nebula.jpg'],
  ['deepsky/andromeda.jpg', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Andromeda_Galaxy_560mm_FL.jpg/1920px-Andromeda_Galaxy_560mm_FL.jpg'],
  ['deepsky/sgr_a_star.jpg', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/EHT_Sagittarius_A_black_hole.tif/lossy-page1-1280px-EHT_Sagittarius_A_black_hole.tif.jpg'],
];

async function main() {
  for (const [relPath, url] of TEXTURES) {
    const dest = path.join(BASE_DIR, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (fs.existsSync(dest) && fs.statSync(dest).size > 4096) {
      continue;
    }
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CosmosAtlasBuild/1.0; https://zynthx.in)' },
    });
    if (!res.ok) {
      throw new Error(`Failed ${relPath}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4096) {
      throw new Error(`Unexpected small file for ${relPath}: ${buf.length} bytes`);
    }
    fs.writeFileSync(dest, buf);
    console.log(`Fetched ${relPath} (${(buf.length / 1024).toFixed(0)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
