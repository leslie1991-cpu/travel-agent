export default {
  fetch(request, env) {
    return env.TRAVEL.fetch(request);
  },
};
