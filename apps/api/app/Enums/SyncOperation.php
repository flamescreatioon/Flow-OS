<?php

namespace App\Enums;

/**
 * What happened to a resource in the change feed (ADR 0044).
 *
 * `deleted` is a tombstone: the row it describes may no longer exist, so a
 * client must remove or hide the record rather than look it up.
 */
enum SyncOperation: string
{
    case Created = 'created';

    case Updated = 'updated';

    case Deleted = 'deleted';
}
