package auth

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"time"

	"github.com/nathanielBellamy/my_website/backend/go/env"
	cmap "github.com/orcaman/concurrent-map/v2"
	"github.com/rs/zerolog"
)

type RecaptchaData struct {
	ClientIP         string
	ProjectID        string
	Token            string
	RecaptchaAction  string
	RecaptchaSiteKey string
}

type AssessmentBody struct {
	Event AssessmentEvent `json:"event"`
}

type AssessmentEvent struct {
	Token          string `json:"token"`
	SiteKey        string `json:"siteKey"`
	ExpectedAction string `json:"expectedAction"`
}

type FrontendJson struct {
	Action string `json:"action"`
	Token  string `json:"token"`
}

var ValidateRecaptcha = func(r *http.Request, log *zerolog.Logger) bool {
	ip := GetClientIpAddr(r)
	var jsonData FrontendJson

	err := json.NewDecoder(r.Body).Decode(&jsonData)
	if err != nil {
		log.Error().
			Err(err).
			Str("ip", ip).
			Msg("Error Decoding Recaptcha Payload")
		return false
	}

	rData := RecaptchaData{
		ClientIP:         ip,
		ProjectID:        os.Getenv("RECAPTCHA_PROJECT_ID"),
		RecaptchaSiteKey: os.Getenv("RECAPTCHA_SITE_KEY"),
		Token:            jsonData.Token,
		RecaptchaAction:  jsonData.Action,
	}

	return CreateAssessment(rData, log)
}

// The configuration accepts a project ID or numeric project number.
var recaptchaProjectID = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*$`)

func CreateAssessment(rData RecaptchaData, log *zerolog.Logger) bool {
	if !recaptchaProjectID.MatchString(rData.ProjectID) {
		log.Error().Msg("Invalid reCAPTCHA project ID")
		return false
	}

	const gBase = "https://recaptchaenterprise.googleapis.com/v1/projects/"
	u, err := url.Parse(gBase)
	if err != nil {
		return false
	}
	u = u.JoinPath(url.PathEscape(rData.ProjectID), "assessments")
	q := u.Query()
	q.Set("key", os.Getenv("GOOGLE_API_KEY"))
	u.RawQuery = q.Encode()

	assessmentEvent := AssessmentEvent{
		Token:          rData.Token,
		SiteKey:        rData.RecaptchaSiteKey,
		ExpectedAction: rData.RecaptchaAction,
	}
	assessmentBody := AssessmentBody{Event: assessmentEvent}

	jsonBody, err := json.Marshal(assessmentBody)

	if err != nil {
		log.Error().
			Err(err).
			Str("ip", rData.ClientIP).
			Msg("Recaptcha Assessment Json")
		return false
	}

	b := bytes.NewBuffer(jsonBody)

	client := http.Client{Timeout: 10 * time.Second}
	response, err := client.Post(u.String(), "application/json", b)
	if err != nil {
		// Transport errors can include the full request URL and API key.
		log.Error().Str("ip", rData.ClientIP).Msg("reCAPTCHA assessment request failed")
		return false
	}
	defer response.Body.Close()

	var assessmentResp AssessmentResp
	assessmentErr := json.NewDecoder(response.Body).Decode(&assessmentResp)
	if assessmentErr != nil {
		log.Error().
			Str("ip", rData.ClientIP).
			Err(assessmentErr).
			Msg("Recaptcha Assement Response")
		return false
	}

	return assessmentResp.RiskAnalysis.Score > 0.5 // closer to 1.0 is safer/more likely legit
}

var SetRecaptchaCookieOnClient = func(
	w http.ResponseWriter,
	cookieJar *cmap.ConcurrentMap[string, Cookie],
	log *zerolog.Logger,
) {
	mode := os.Getenv("MODE")
	isLocalhost := env.IsLocalhost(mode)
	var name string
	if isLocalhost {
		name = "nbs-psr"
	} else {
		name = "__Secure-nbs-psr"
	}
	// set cookie on client
	var h Hash
	sessionToken, err := h.Generate(time.Now().String())
	if err != nil {
		log.Error().
			Err(err).
			Msg("Generate PS Cookie Token")
		return
	}

	c := http.Cookie{
		Name:     name,
		Value:    sessionToken,
		Path:     "/",
		MaxAge:   60 * 60 * 2,  // two hours or whenever the server restarts as cookieJar is in-memory
		Secure:   !isLocalhost, // https only
		HttpOnly: true,         // don't let JS touch it
		SameSite: http.SameSiteLaxMode,
	}

	cookieJar.SetIfAbsent(sessionToken, Cookie{Valid: true, Type: CTPSR})
	http.SetCookie(w, &c)
}
