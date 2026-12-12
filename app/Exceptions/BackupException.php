<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * A backup could not be created, read or restored. The message is safe to show to admins.
 */
class BackupException extends RuntimeException {}
