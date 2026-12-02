const schema = require('./website-schema.cjs');
const { omitSourceFields } = require('./source-metadata.cjs');

// Validate BEFORE projecting. An unexpected field must never disappear into an
// output filter. Keep the source intact for its own preservation comparison.
function projectExport(source, { restrictedAudience = false } = {}) {
  if (!source) return source;
  for (const [slug, trip] of Object.entries(source.trips)) {
    schema.sectionKeys(trip.sections, slug, { source: true });
    schema.timelineTiming(trip, slug);
    schema.bilingualTitles(trip, slug);
    schema.dailyTopics(trip, slug);
    schema.participantImages(trip, slug);
    schema.attractionPhotos(trip, slug);
    schema.bookingRecords(trip, slug);
  }
  const data = structuredClone(source);
  for (const [slug, trip] of Object.entries(data.trips)) {
    const { bookings, bookingChecklist } = trip.sections;
    omitSourceFields(bookings, 'bookings');
    omitSourceFields(bookings?.hotel, 'bookings.hotel');
    for (const flight of bookings?.flights ?? []) {
      omitSourceFields(flight, 'bookings.flights[]');
      for (const traveller of flight.travellers ?? []) omitSourceFields(traveller, 'bookings.flights[].travellers[]');
    }
    if (!restrictedAudience) {
      if (bookings?.hotel) delete bookings.hotel.voucher;
      if (bookings?.documents) {
        bookings.documents = bookings.documents.filter(document => !['hotel', 'insurance'].includes(document.category));
      }
      for (const item of bookingChecklist?.items ?? []) {
        if (['hotel', 'insurance'].includes(item.category)) delete item.documents;
      }
    }
    schema.sectionKeys(trip.sections, slug);
  }
  return data;
}

module.exports = { projectExport };
