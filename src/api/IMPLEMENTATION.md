# esmBot Media API

The esmBot Media API is a combined HTTP and WebSocket API. The default port to access the API is 3762. The API supports very basic authentication, which is defined on the server via the `PASS` environment variable and is sent from the client via the Authentication header in both HTTP and WS requests.

## HTTP

### GET `/media/?id=<job id>`

Get output data after job is finished running. The Content-Type header is properly set.

### GET `/count`

Get the current amount of running jobs. Response is a plaintext number value.

## WebSockets

A client sends _requests_ (T-messages) to a server, which subsequently _replies_ (R-messages) to the client.

### Message IDs

- Rerror 0x01
- Tqueue 0x02
- Rqueue 0x03
- Tcancel 0x04
- Rcancel 0x05
- Twait 0x06
- Rwait 0x07
- Rinit 0x08
- Rclose 0xFF

### Messages

[n] means n bytes.
[s] means a string that goes until the end of the message.
[j] means JSON data that goes until the end of the message.
`tag` is used to identify a request/response pair. `jid` is used to identify a job. `job` is a job object.

- Rerror tag[2] error[j]
- Tqueue tag[2] jid[8] job[j]
- Rqueue tag[2]
- Tcancel tag[2] jid[8]
- Rcancel tag[2]
- Twait tag[2] jid[8]
- Rwait tag[2]
- Rinit tag[2] max_jobs[2] running_jobs[2] formats[j]
- Rclose

### Job Object

The job object is formatted like this:

```js
{
  "cmd": string,        // name of internal media command, e.g. caption
  "inputs": [{          // array of objects describing the input media
    "path": string,     // canonical media URL, used for getting the actual input
  }],
  "params": {           // content varies depending on the command, some common parameters are listed here
    "togif": boolean,   // convert output to gif
    ...
  },
  "id": string,         // identifier for the job object
}
```
