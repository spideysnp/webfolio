export type Project = { name: string; tags: string; image: string; slug: string };

/** The mockup's rule: lower-case, runs of non [a-z0-9] become '-', trim leading/trailing '-'. */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** URL of a photo in public/media under the site's base path; `480` picks the small variant. */
export function mediaUrl(image: string, size?: 480): string {
  return `${import.meta.env.BASE_URL}media/${image}${size ? `_${size}` : ''}.webp`;
}

const RAW: ReadonlyArray<readonly [name: string, tags: string, image: string]> = [
  ['Weather ETL', 'Airflow · Postgres', 'grass_shore_blue_waves'],
  ['Spotify Listening Lake', 'Python · S3 · dbt', 'sunflowers_underwater_glass_tower'],
  ['NYC Taxi Warehouse', 'Snowflake · SQL', 'tomorrowland_futuristic_city'],
  ['Stream Monitor', 'Kafka · Grafana', 'chrome_spheres_ocean_reflection'],
  ['Crypto Price Pipeline', 'Spark · Delta', 'underwater_eco_dome_city'],
  ['Retail Forecast', 'scikit-learn', 'ladybug_lily_pad_ripples'],
  ['Wind Power Analytics', 'Pandas · Streamlit', 'ocean_city_wind_turbine'],
  ['Log Search', 'Elasticsearch', 'glowing_green_glass_shelves'],
  ['Sensor Lakehouse', 'Databricks', 'underwater_grass_daisies_bubbles'],
  ['Game Stats API', 'FastAPI · Redis', 'windows_vista_desktop'],
  ['Fish Species CV', 'PyTorch', 'fresh_betta_fish_poster'],
  ['Data Quality Checks', 'Great Expectations', 'green_hills_waterfall_bubbles'],
];

export const projects: Project[] = RAW.map(([name, tags, image]) => ({ name, tags, image, slug: slug(name) }));

export function projectBySlug(s: string): Project | undefined {
  return projects.find((p) => p.slug === s);
}
