import * as migration_20261111_153402_initial from './20261111_153402_initial';
import * as migration_20261113_183625_schedule_publish_jobs from './20261113_183625_schedule_publish_jobs';
import * as migration_20261114_142001_redirects from './20261114_142001_redirects';
import * as migration_20261114_150311_videos from './20261114_150311_videos';
import * as migration_20261121_151904 from './20261121_151904';
import * as migration_20261121_170920 from './20261121_170920';
import * as migration_20261128_122514_add_ads from './20261128_122514_add_ads';
import * as migration_20261129_113036 from './20261129_113036';
import * as migration_20261218_141822 from './20261218_141822';

export const migrations = [
  {
    up: migration_20261111_153402_initial.up,
    down: migration_20261111_153402_initial.down,
    name: '20261111_153402_initial',
  },
  {
    up: migration_20261113_183625_schedule_publish_jobs.up,
    down: migration_20261113_183625_schedule_publish_jobs.down,
    name: '20261113_183625_schedule_publish_jobs',
  },
  {
    up: migration_20261114_142001_redirects.up,
    down: migration_20261114_142001_redirects.down,
    name: '20261114_142001_redirects',
  },
  {
    up: migration_20261114_150311_videos.up,
    down: migration_20261114_150311_videos.down,
    name: '20261114_150311_videos',
  },
  {
    up: migration_20261121_151904.up,
    down: migration_20261121_151904.down,
    name: '20261121_151904',
  },
  {
    up: migration_20261121_170920.up,
    down: migration_20261121_170920.down,
    name: '20261121_170920',
  },
  {
    up: migration_20261128_122514_add_ads.up,
    down: migration_20261128_122514_add_ads.down,
    name: '20261128_122514_add_ads',
  },
  {
    up: migration_20261129_113036.up,
    down: migration_20261129_113036.down,
    name: '20261129_113036',
  },
  {
    up: migration_20261218_141822.up,
    down: migration_20261218_141822.down,
    name: '20261218_141822'
  },
];
