<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * An update problem whose message is safe to show to administrators.
 */
class UpdateException extends RuntimeException {}
