<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Application updater
    |--------------------------------------------------------------------------
    |
    | The admin panel checks the latest release tag of this public GitHub
    | repository. Installing it is done by docker/update.sh on the host, which
    | picks up requests written to the shared state directory.
    |
    */

    'repository' => env('UPDATER_REPOSITORY', 'seftianandy/buku-tamu'),

    'state_path' => env('UPDATER_STATE_PATH', base_path('.updater')),

    'version_file' => base_path('VERSION'),

    'cache_minutes' => (int) env('UPDATER_CACHE_MINUTES', 10),

    'heartbeat_seconds' => 180,

];
