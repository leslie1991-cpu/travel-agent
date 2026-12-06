const schema = require('./website-schema.cjs');
const { omitSourceFields } = require('./source-metadata.cjs');

// These are private booking evidence links, independent of the document's
// category. Ordinary public documents retain their existing release checks.
function privateDocument(document) {
  if (!document.url) return false;
  return ['drive.google.com', 'docs.google.com'].includes(new URL(document.url).hostname);
}

// Validate BEFORE projecting. An unexpected field must never disappear into an
// output filter. Keep the source intact for its own preservation comparison.
function projectExport(source, options) {
  return project(source, options, false);
}

// Only the release comparison reads legacy scalars. Leave their original text
// and shape intact so the same preservation checks compare the original records.
function projectHistoricalBaseline(baseline, options) {
  return project(baseline, options, true);
}

function project(source, { restrictedAudience = false } = {}, historicalBaseline) {
  if (!source) return source;
  for (const [slug, trip] of Object.entries(source.trips)) {
    if(trip.sections.itineraryRules?.schedulingScope)require('./schedule-scope.cjs').partition(trip);
    schema.sectionKeys(trip.sections, slug, { source: true, historicalBaseline });
    schema.timelineTiming(trip, slug);
    schema.bilingualTitles(trip, slug, { historicalBaseline });
    schema.dailyTopics(trip, slug);
    schema.participantImages(trip, slug);
    schema.attractionPhotos(trip, slug);
    schema.bookingRecords(trip, slug);
  }
  const data = structuredClone(source);
  for (const [slug, trip] of Object.entries(data.trips)) {
    if(trip.sections.itineraryRules?.foodPool)trip.sections=require('./workbook-food-pool.cjs').project(trip.sections);
    const { bookings, bookingChecklist } = trip.sections;
    omitSourceFields(trip.sections.itineraryRules, 'itineraryRules');
    omitSourceFields(bookings, 'bookings');
    omitSourceFields(bookings?.hotel, 'bookings.hotel');
    for (const flight of bookings?.flights ?? []) {
      omitSourceFields(flight, 'bookings.flights[]');
      for (const traveller of flight.travellers ?? []) omitSourceFields(traveller, 'bookings.flights[].travellers[]');
    }
    if (!restrictedAudience) {
      if (bookings?.hotel) delete bookings.hotel.voucher;
      if (bookings?.documents) {
        bookings.documents = bookings.documents.filter(document =>
          !['hotel', 'insurance'].includes(document.category) && !privateDocument(document));
      }
      for (const item of bookingChecklist?.items ?? []) {
        if (['hotel', 'insurance'].includes(item.category)) delete item.documents;
        else if (item.documents) item.documents = item.documents.filter(document => !privateDocument(document));
        delete item.confirmationReference;
      }
    }
    schema.sectionKeys(trip.sections, slug, { historicalBaseline });
  }
  return data;
}

module.exports = { projectExport, projectHistoricalBaseline };
