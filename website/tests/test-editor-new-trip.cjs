'use strict';
require('node:child_process').execFileSync(process.execPath,[require.resolve('../itinerary-editor/test-new-trip.cjs')],{stdio:'inherit'});
