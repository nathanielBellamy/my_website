import { environment as localhost } from './environment.localhost';

// ng serve proxies relative API requests to the local Go backend.
export const environment = {
  ...localhost,
  BASE_URL: '',
};
