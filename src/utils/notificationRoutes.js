// PLACEHOLDER paths: replace with your real Expo Router paths
export const routes = {
  student: {
    courses: () => "/(student)/courses",
    course: (id) => `/(student)/courses/${id}`,
    session: () => `/(student)/courses/sessionDetail`,
  },
  lecturer: {
    courses: () => "/(lecturer)/courses",
    course: (id) => `/(lecturer)/courses/${id}`,
    session: (id) => `/sessions/${id}`,
  },
};
